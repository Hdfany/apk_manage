package com.seoho.vocab;

import android.Manifest;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;

/**
 * 오후 3시 / 8시에 깨어나 오늘 필수 과제(리얼·영어·수학) 완료 여부를
 * 서버(task_logs)에서 확인하고, 남은 게 있을 때만 알림을 띄운다.
 * 서버 확인이 안 되면(네트워크 오류, Apps Script 재배포 전 등)
 * 남은 과제 이름 없이 일반 알림을 띄운다.
 */
public class TaskReminderReceiver extends BroadcastReceiver {

    private static final String TASK_LOGS_URL =
            "https://script.google.com/macros/s/AKfycbwaOLjWbR_wSKYfp_604ALvpOOK-zbhXVquYacAMM1wpFr8Mo8AKyL_TId6eJWtdqu6/exec"
                    + "?action=getTaskLogs&env=prod";

    private static final String[] MATH_FIELDS = {
            "math_prism", "math_kma", "math_sen", "math_didimdol", "math_preview"
    };

    @Override
    public void onReceive(Context context, Intent intent) {
        int hour = intent != null
                ? intent.getIntExtra(TaskReminderScheduler.EXTRA_HOUR, 15)
                : 15;
        // 다음 날 같은 시각을 위해 먼저 다시 예약해 둔다.
        TaskReminderScheduler.scheduleAll(context);

        final PendingResult pendingResult = goAsync();
        final Context appContext = context.getApplicationContext();
        new Thread(() -> {
            try {
                List<String> remaining = fetchRemainingTasks();
                // remaining == null  -> 확인 불가: 일반 알림
                // remaining.isEmpty() -> 오늘 필수 완료: 알림 없음
                if (remaining == null || !remaining.isEmpty()) {
                    showNotification(appContext, hour, remaining);
                }
            } catch (Exception ignored) {
                try {
                    showNotification(appContext, hour, null);
                } catch (Exception ignored2) {
                }
            } finally {
                pendingResult.finish();
            }
        }).start();
    }

    /**
     * @return 남은 필수 과제 이름 목록. 확인 불가하면 null.
     */
    private List<String> fetchRemainingTasks() {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(TASK_LOGS_URL);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(10000);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestProperty("Accept", "application/json");
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) return null;

            StringBuilder sb = new StringBuilder();
            try (InputStream in = conn.getInputStream();
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(in, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) sb.append(line);
            }

            JSONObject root = new JSONObject(sb.toString());
            if (!root.optBoolean("ok", false)) return null;
            JSONObject logs = root.optJSONObject("logs");
            if (logs == null) return null;

            SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            Calendar today = Calendar.getInstance();
            String todayKey = fmt.format(today.getTime());
            JSONObject todayLog = logs.optJSONObject(todayKey);

            boolean realDone = todayLog != null && (
                    todayLog.optBoolean("real_live", false)
                            || todayLog.optBoolean("real_gv_writing", false)
                            || todayLog.optBoolean("real_gv_speaking", false)
                            || todayLog.optBoolean("real_word_study", false));
            boolean englishDone = todayLog != null
                    && todayLog.optBoolean("english_focus", false);

            boolean mathDoneToday = false;
            if (todayLog != null) {
                for (String field : MATH_FIELDS) {
                    if (todayLog.optBoolean(field, false)) {
                        mathDoneToday = true;
                        break;
                    }
                }
            }
            boolean mathDone = mathDoneToday || isMathWeekComplete(logs, today, fmt);

            List<String> remaining = new ArrayList<>();
            if (!realDone) remaining.add("리얼");
            if (!englishDone) remaining.add("영어");
            if (!mathDone) remaining.add("수학");
            return remaining;
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    /** 이번 주(월~일) 안에 수학 5개가 각각 한 번씩 체크됐는지. */
    private boolean isMathWeekComplete(JSONObject logs, Calendar today, SimpleDateFormat fmt) {
        Calendar monday = (Calendar) today.clone();
        int dow = monday.get(Calendar.DAY_OF_WEEK); // 일=1 ... 토=7
        int daysSinceMonday = (dow + 5) % 7;        // 월=0 ... 일=6
        monday.add(Calendar.DAY_OF_YEAR, -daysSinceMonday);

        boolean[] done = new boolean[MATH_FIELDS.length];
        for (int d = 0; d < 7; d++) {
            Calendar day = (Calendar) monday.clone();
            day.add(Calendar.DAY_OF_YEAR, d);
            JSONObject log = logs.optJSONObject(fmt.format(day.getTime()));
            if (log == null) continue;
            for (int i = 0; i < MATH_FIELDS.length; i++) {
                if (log.optBoolean(MATH_FIELDS[i], false)) done[i] = true;
            }
        }
        for (boolean b : done) {
            if (!b) return false;
        }
        return true;
    }

    private void showNotification(Context context, int hour, List<String> remaining) {
        showNotificationInternal(context, hour, remaining, pickNotificationImage(hour), 3000 + hour);
    }

    /**
     * 개발자 모드 6번(알림 시안 미리보기)에서 호출: 지정한 그림(0~6)과
     * 문구(15시/20시)로 실제 알림을 즉시 띄운다. 발송했으면 true.
     */
    public static boolean showPreviewNotification(Context context, int imageIndex, boolean evening) {
        int idx = ((imageIndex % NOTIFICATION_IMAGES.length) + NOTIFICATION_IMAGES.length)
                % NOTIFICATION_IMAGES.length;
        return showNotificationInternal(
                context, evening ? 20 : 15, null, NOTIFICATION_IMAGES[idx], 3900 + idx);
    }

    private static boolean showNotificationInternal(
            Context context, int hour, List<String> remaining, int imageRes, int notificationId) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && ContextCompat.checkSelfPermission(
                        context, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        TaskReminderScheduler.ensureChannel(context);

        boolean evening = hour >= 20;
        String title = evening
                ? "자기 전에 베베랑 마무리하자 🌙"
                : "서호야, 베베랑 같이 하자! 🐱";
        String body = evening
                ? "오늘 필수 과제가 아직 안 끝났어. 지금 하면 자동차 퀴즈 보상도 받을 수 있어!"
                : "오늘 과제가 아직 남아 있어. 베베가 옆에서 응원할게, 하나씩 체크해 볼까?";
        if (remaining != null && !remaining.isEmpty()) {
            body = body + "\n남은 과제: " + String.join(", ", remaining);
        }

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
                context,
                2000 + hour,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Bitmap bebe = BitmapFactory.decodeResource(
                context.getResources(), imageRes);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(
                context, TaskReminderScheduler.CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setDefaults(NotificationCompat.DEFAULT_SOUND
                        | NotificationCompat.DEFAULT_VIBRATE)
                .setAutoCancel(true)
                .setContentIntent(contentIntent);

        if (bebe != null) {
            builder.setLargeIcon(bebe);
            if (!evening) {
                // 오후 3시: 큰 그림 배너 (펼쳤을 때)
                builder.setStyle(new NotificationCompat.BigPictureStyle()
                        .bigPicture(bebe)
                        .bigLargeIcon((Bitmap) null)
                        .setSummaryText(body));
            }
        }

        NotificationManagerCompat.from(context).notify(notificationId, builder.build());
        return true;
    }

    private static final int[] NOTIFICATION_IMAGES = {
            R.drawable.bebe_notification_1,
            R.drawable.bebe_notification_2,
            R.drawable.bebe_notification_3,
            R.drawable.bebe_notification_4,
            R.drawable.bebe_notification_5,
            R.drawable.bebe_notification_6,
            R.drawable.bebe_notification_7
    };

    /**
     * 날짜(epoch day) 기준으로 7장 그림을 하루씩 돌아가며 고른다.
     * 15시와 20시는 같은 날 다른 그림이 나오도록 20시에 +3 오프셋을 준다.
     * 7번(밤 마무리 그림)은 20시에 더 자주 나오도록, 20시에는
     * 일주일 중 이틀(오프셋 결과가 4 또는 5인 날)에도 7번을 쓴다.
     */
    private int pickNotificationImage(int hour) {
        long epochDay = System.currentTimeMillis() / 86400000L;
        int index = (int) (epochDay % NOTIFICATION_IMAGES.length);
        if (hour >= 20) {
            index = (index + 3) % NOTIFICATION_IMAGES.length;
            if (index == 4 || index == 5) {
                index = 6; // 밤 마무리 그림을 저녁에 더 자주
            }
        }
        return NOTIFICATION_IMAGES[index];
    }
}
