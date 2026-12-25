package com.seoho.vocab;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.util.AttributeSet;
import android.view.View;
import android.view.animation.LinearInterpolator;

import androidx.annotation.Nullable;

/**
 * 스플래시 화면용 커스텀 애니메이션 뷰:
 * 민트-블루 파스텔 펼친 단어장 책장 넘김 + 웃는 큰 별 및 반짝이는 작은 별들.
 * 외부 라이브러리 없이 Canvas + ValueAnimator만 사용.
 */
public class SplashBookView extends View {

    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint strokePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path();
    private final RectF rect = new RectF();

    private ValueAnimator animator;
    private float phase = 0f;

    public SplashBookView(Context context) {
        super(context);
        init();
    }

    public SplashBookView(Context context, @Nullable AttributeSet attrs) {
        super(context, attrs);
        init();
    }

    public SplashBookView(Context context, @Nullable AttributeSet attrs, int defStyleAttr) {
        super(context, attrs, defStyleAttr);
        init();
    }

    private void init() {
        strokePaint.setStyle(Paint.Style.STROKE);
        strokePaint.setStrokeCap(Paint.Cap.ROUND);
        strokePaint.setStrokeJoin(Paint.Join.ROUND);
    }

    public void startAnimation() {
        if (animator != null && animator.isRunning()) {
            return;
        }
        animator = ValueAnimator.ofFloat(0f, 1f);
        animator.setDuration(2200L);
        animator.setRepeatCount(ValueAnimator.INFINITE);
        animator.setRepeatMode(ValueAnimator.RESTART);
        animator.setInterpolator(new LinearInterpolator());
        animator.addUpdateListener(anim -> {
            phase = (float) anim.getAnimatedValue();
            invalidate();
        });
        animator.start();
    }

    public void stopAnimation() {
        if (animator != null) {
            animator.removeAllUpdateListeners();
            animator.cancel();
            animator = null;
        }
    }

    @Override
    protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        if (getVisibility() == VISIBLE) {
            startAnimation();
        }
    }

    @Override
    protected void onDetachedFromWindow() {
        stopAnimation();
        super.onDetachedFromWindow();
    }

    @Override
    protected void onVisibilityChanged(View changedView, int visibility) {
        super.onVisibilityChanged(changedView, visibility);
        if (visibility == VISIBLE) {
            startAnimation();
        } else {
            stopAnimation();
        }
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float w = getWidth();
        float h = getHeight();
        if (w <= 0f || h <= 0f) {
            return;
        }

        float s = Math.min(w, h);
        float cx = w * 0.5f;
        float bookBaseY = h * 0.78f;

        // 1. 책 아래 부드러운 바닥 그림자
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(Color.argb(36, 46, 108, 128));
        rect.set(cx - s * 0.36f, bookBaseY - s * 0.02f, cx + s * 0.36f, bookBaseY + s * 0.08f);
        canvas.drawOval(rect, paint);

        // 2. 위쪽 떠다니는 반짝이 별들 (큰 웃는 별 1개 + 작은 별 4개)
        drawStars(canvas, cx, h, s);

        // 3. 책 본체 (하드커버 + 크림 페이지 + 빨간 책갈피 리본)
        float bookBob = (float) Math.sin(phase * Math.PI * 2.0) * (s * 0.012f);
        canvas.save();
        canvas.translate(0f, bookBob);
        drawBook(canvas, cx, bookBaseY, s);
        canvas.restore();
    }

    private void drawStars(Canvas canvas, float cx, float h, float s) {
        float twoPi = (float) (Math.PI * 2.0);

        // 작은 반짝이 별 4개
        drawTwinkleStar(canvas, cx - s * 0.28f, h * 0.26f + (float) Math.sin(phase * twoPi + 0.5f) * s * 0.02f,
                s * 0.065f, 0.45f + 0.55f * (float) Math.abs(Math.sin(phase * twoPi + 0.4f)),
                Color.rgb(255, 214, 79));
        drawTwinkleStar(canvas, cx + s * 0.27f, h * 0.23f + (float) Math.cos(phase * twoPi + 1.1f) * s * 0.02f,
                s * 0.058f, 0.40f + 0.60f * (float) Math.abs(Math.cos(phase * twoPi + 0.9f)),
                Color.rgb(255, 224, 102));
        drawTwinkleStar(canvas, cx - s * 0.37f, h * 0.40f + (float) Math.sin(phase * twoPi + 2.2f) * s * 0.015f,
                s * 0.042f, 0.35f + 0.65f * (float) Math.abs(Math.sin(phase * twoPi + 2.0f)),
                Color.rgb(255, 198, 66));
        drawTwinkleStar(canvas, cx + s * 0.36f, h * 0.38f + (float) Math.cos(phase * twoPi + 2.8f) * s * 0.015f,
                s * 0.046f, 0.35f + 0.65f * (float) Math.abs(Math.sin(phase * twoPi + 1.4f)),
                Color.rgb(255, 206, 86));

        // 가운데 큰 웃는 별
        float bigStarY = h * 0.22f + (float) Math.sin(phase * twoPi) * (s * 0.025f);
        float bigScale = 0.94f + 0.08f * (float) Math.sin(phase * twoPi * 2.0);
        float bigRadius = s * 0.135f * bigScale;

        // 별 은은한 후광
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(Color.argb(65, 255, 224, 102));
        canvas.drawCircle(cx, bigStarY, bigRadius * 1.28f, paint);

        drawFivePointStar(canvas, cx, bigStarY, bigRadius, bigRadius * 0.50f,
                Color.rgb(255, 212, 71), Color.rgb(235, 159, 46), s * 0.014f);

        // 큰 별의 귀여운 웃는 얼굴
        float eyeOffsetX = bigRadius * 0.22f;
        float eyeY = bigStarY - bigRadius * 0.05f;
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(Color.rgb(92, 62, 32));
        canvas.drawCircle(cx - eyeOffsetX, eyeY, bigRadius * 0.075f, paint);
        canvas.drawCircle(cx + eyeOffsetX, eyeY, bigRadius * 0.075f, paint);

        // 볼터치
        paint.setColor(Color.argb(115, 255, 130, 120));
        canvas.drawCircle(cx - eyeOffsetX * 1.35f, eyeY + bigRadius * 0.14f, bigRadius * 0.08f, paint);
        canvas.drawCircle(cx + eyeOffsetX * 1.35f, eyeY + bigRadius * 0.14f, bigRadius * 0.08f, paint);

        // 웃는 입
        strokePaint.setColor(Color.rgb(92, 62, 32));
        strokePaint.setStrokeWidth(Math.max(2f, s * 0.014f));
        rect.set(cx - bigRadius * 0.16f, bigStarY + bigRadius * 0.01f,
                cx + bigRadius * 0.16f, bigStarY + bigRadius * 0.22f);
        canvas.drawArc(rect, 15f, 150f, false, strokePaint);
    }

    private void drawTwinkleStar(Canvas canvas, float cx, float cy, float size, float alphaFactor, int color) {
        float r = size * (0.78f + 0.28f * alphaFactor);
        int alpha = Math.max(40, Math.min(255, (int) (alphaFactor * 255f)));
        int fill = Color.argb(alpha, Color.red(color), Color.green(color), Color.blue(color));
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(fill);

        path.reset();
        path.moveTo(cx, cy - r);
        path.quadTo(cx, cy, cx + r, cy);
        path.quadTo(cx, cy, cx, cy + r);
        path.quadTo(cx, cy, cx - r, cy);
        path.quadTo(cx, cy, cx, cy - r);
        path.close();
        canvas.drawPath(path, paint);
    }

    private void drawFivePointStar(Canvas canvas, float cx, float cy, float outerR, float innerR,
                                   int fillColor, int strokeColor, float strokeW) {
        path.reset();
        for (int i = 0; i < 10; i++) {
            double angle = Math.toRadians(i * 36.0 - 90.0);
            float radius = (i % 2 == 0) ? outerR : innerR;
            float x = cx + (float) (Math.cos(angle) * radius);
            float y = cy + (float) (Math.sin(angle) * radius);
            if (i == 0) {
                path.moveTo(x, y);
            } else {
                path.lineTo(x, y);
            }
        }
        path.close();

        paint.setStyle(Paint.Style.FILL);
        paint.setColor(fillColor);
        canvas.drawPath(path, paint);

        strokePaint.setColor(strokeColor);
        strokePaint.setStrokeWidth(strokeW);
        canvas.drawPath(path, strokePaint);
    }

    private void drawBook(Canvas canvas, float cx, float baseY, float s) {
        float halfW = s * 0.34f;
        float bookH = s * 0.28f;
        float topY = baseY - bookH;
        float spineDip = s * 0.035f;

        // 하드커버 (민트-블루 파스텔 톤)
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(Color.rgb(78, 149, 199));
        path.reset();
        path.moveTo(cx - halfW - s * 0.025f, topY + s * 0.02f);
        path.quadTo(cx - halfW * 0.5f, topY - s * 0.015f, cx, topY + spineDip + s * 0.015f);
        path.quadTo(cx + halfW * 0.5f, topY - s * 0.015f, cx + halfW + s * 0.025f, topY + s * 0.02f);
        path.lineTo(cx + halfW + s * 0.018f, baseY + s * 0.01f);
        path.quadTo(cx + halfW * 0.5f, baseY - s * 0.02f, cx, baseY + spineDip * 0.9f);
        path.quadTo(cx - halfW * 0.5f, baseY - s * 0.02f, cx - halfW - s * 0.018f, baseY + s * 0.01f);
        path.close();
        canvas.drawPath(path, paint);

        // 왼쪽 고정 페이지 (크림 화이트)
        paint.setColor(Color.rgb(255, 252, 244));
        path.reset();
        path.moveTo(cx - halfW, topY);
        path.quadTo(cx - halfW * 0.45f, topY - s * 0.035f, cx, topY + spineDip);
        path.lineTo(cx, baseY + spineDip * 0.55f);
        path.quadTo(cx - halfW * 0.45f, baseY - s * 0.045f, cx - halfW, baseY - s * 0.01f);
        path.close();
        canvas.drawPath(path, paint);

        // 오른쪽 고정 페이지 (살짝 따뜻한 크림 톤)
        paint.setColor(Color.rgb(250, 246, 236));
        path.reset();
        path.moveTo(cx + halfW, topY);
        path.quadTo(cx + halfW * 0.45f, topY - s * 0.035f, cx, topY + spineDip);
        path.lineTo(cx, baseY + spineDip * 0.55f);
        path.quadTo(cx + halfW * 0.45f, baseY - s * 0.045f, cx + halfW, baseY - s * 0.01f);
        path.close();
        canvas.drawPath(path, paint);

        // 페이지 위 귀여운 글줄 라인
        strokePaint.setColor(Color.rgb(207, 224, 229));
        strokePaint.setStrokeWidth(Math.max(2f, s * 0.012f));
        for (int i = 0; i < 3; i++) {
            float ly = topY + s * (0.068f + i * 0.056f);
            canvas.drawLine(cx - halfW * 0.80f, ly, cx - halfW * 0.22f, ly + s * 0.014f, strokePaint);
            canvas.drawLine(cx + halfW * 0.22f, ly + s * 0.014f, cx + halfW * 0.80f, ly, strokePaint);
        }

        // 오른쪽 -> 왼쪽으로 사르르 넘어가는 책장 애니메이션
        drawFlippingPage(canvas, cx, topY, baseY, halfW, spineDip, s);

        // 가운데 책등 그림자
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(Color.argb(45, 78, 149, 199));
        canvas.drawRect(cx - s * 0.008f, topY + spineDip, cx + s * 0.008f, baseY + spineDip * 0.55f, paint);

        // 빨간 책갈피 리본 (앱 아이콘 포인트 컬러)
        paint.setColor(Color.rgb(232, 92, 92));
        float ribW = s * 0.05f;
        float ribTop = topY + spineDip + s * 0.01f;
        float ribBot = baseY + s * 0.06f;
        path.reset();
        path.moveTo(cx - ribW * 0.5f, ribTop);
        path.lineTo(cx + ribW * 0.5f, ribTop);
        path.lineTo(cx + ribW * 0.5f, ribBot);
        path.lineTo(cx, ribBot - s * 0.028f);
        path.lineTo(cx - ribW * 0.5f, ribBot);
        path.close();
        canvas.drawPath(path, paint);
    }

    private void drawFlippingPage(Canvas canvas, float cx, float topY, float baseY,
                                  float halfW, float spineDip, float s) {
        // 0.0~0.75 구간에 걸쳐 오른쪽(1) -> 왼쪽(-1)으로 넘기고, 0.75~1.0은 잠깐 쉬며 리듬감 부여
        float raw = Math.min(1f, phase / 0.78f);
        // smoothstep easing
        float t = raw * raw * (3f - 2f * raw);
        float angle = (float) (t * Math.PI);
        float cos = (float) Math.cos(angle);
        float sin = (float) Math.sin(angle);

        float edgeX = cx + halfW * cos;
        float liftY = sin * s * 0.145f;
        float midCtrlX = cx + halfW * 0.52f * cos;
        float midTopY = topY - s * 0.03f - liftY;
        float midBotY = baseY - s * 0.04f - liftY * 0.65f;

        // 넘어가는 페이지 아래 옅은 그림자
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(Color.argb((int) (34 * sin), 50, 90, 110));
        path.reset();
        path.moveTo(cx, topY + spineDip);
        path.lineTo(cx + halfW * 0.90f * cos, topY + spineDip * 0.5f);
        path.lineTo(cx + halfW * 0.90f * cos, baseY - s * 0.01f);
        path.lineTo(cx, baseY + spineDip * 0.55f);
        path.close();
        canvas.drawPath(path, paint);

        // 넘어가는 책장 본체
        int shade = (int) (255 - 16 * sin);
        paint.setColor(Color.rgb(shade, Math.max(0, shade - 3), Math.max(0, shade - 10)));
        path.reset();
        path.moveTo(cx, topY + spineDip);
        path.quadTo(midCtrlX, midTopY, edgeX, topY - liftY * 0.55f);
        path.lineTo(edgeX, baseY - s * 0.01f - liftY * 0.45f);
        path.quadTo(midCtrlX, midBotY, cx, baseY + spineDip * 0.55f);
        path.close();
        canvas.drawPath(path, paint);

        // 책장 테두리 라인
        strokePaint.setColor(Color.rgb(198, 219, 224));
        strokePaint.setStrokeWidth(Math.max(2f, s * 0.010f));
        canvas.drawPath(path, strokePaint);
    }
}
