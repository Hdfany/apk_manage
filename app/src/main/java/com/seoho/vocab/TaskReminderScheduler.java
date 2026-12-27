package com.seoho.vocab;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/**
 * 매일 오후 3시 / 오후 8시 과제 알림 예약.
 * 오늘 필수(리얼·영어·수학)를 다 했는지는 알림이 울리는 시점에
 * TaskReminderReceiver가 서버 기록을 확인해서 결정한다.
 */
public final class TaskReminderScheduler {

    public static final String CHANNEL_ID = "task_reminder";
    public static final String EXTRA_HOUR = "reminder_hour";

    private static final int[] REMINDER_HOURS = {15, 20};

    private TaskReminderScheduler() {
    }

    public static void scheduleAll(Context context) {
        ensureChannel(context);
        AlarmManager alarmManager =
                (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) return;

        for (int hour : REMINDER_HOURS) {
            long triggerAt = nextTriggerMillis(hour);
            PendingIntent pendingIntent = reminderPendingIntent(context, hour);
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                        && alarmManager.canScheduleExactAlarms()) {
                    alarmManager.setExactAndAllowWhileIdle(
                            AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent);
                } else {
                    // 정확 알람 권한이 없어도 몇 분 안쪽으로 울리는 비정확 예약
                    alarmManager.setAndAllowWhileIdle(
                            AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent);
                }
            } catch (SecurityException e) {
                try {
                    alarmManager.setAndAllowWhileIdle(
                            AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent);
                } catch (Exception ignored) {
                }
            } catch (Exception ignored) {
            }
        }
    }

    /** 오늘 해당 시각이 지났으면 내일 같은 시각. */
    static long nextTriggerMillis(int hour) {
        java.util.Calendar cal = java.util.Calendar.getInstance();
        cal.set(java.util.Calendar.HOUR_OF_DAY, hour);
        cal.set(java.util.Calendar.MINUTE, 0);
        cal.set(java.util.Calendar.SECOND, 0);
        cal.set(java.util.Calendar.MILLISECOND, 0);
        if (cal.getTimeInMillis() <= System.currentTimeMillis()) {
            cal.add(java.util.Calendar.DAY_OF_YEAR, 1);
        }
        return cal.getTimeInMillis();
    }

    private static PendingIntent reminderPendingIntent(Context context, int hour) {
        Intent intent = new Intent(context, TaskReminderReceiver.class);
        intent.putExtra(EXTRA_HOUR, hour);
        return PendingIntent.getBroadcast(
                context,
                1000 + hour,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    public static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        if (manager.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "과제 알림",
                NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription("오늘 필수 과제가 남아 있을 때 베베가 알려줘요");
        channel.enableVibration(true);
        manager.createNotificationChannel(channel);
    }
}
