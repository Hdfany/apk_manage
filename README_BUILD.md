# 서호 영단어 Android WebView APK 프로젝트

이 폴더는 서호(Leo)의 패밀리 링크 관리 폰에 설치하기 위한 전용 Android WebView 앱(`서호 영단어`, `com.seoho.vocab`) 프로젝트입니다.

## 주요 설정
- **앱 이름**: 서호 영단어
- **패키지명**: `com.seoho.vocab`
- **로드 URL**: `https://script.google.com/macros/s/AKfycbwaOLjWbR_wSKYfp_604ALvpOOK-zbhXVquYacAMM1wpFr8Mo8AKyL_TId6eJWtdqu6/exec`
- **권한**: `android.permission.INTERNET`만 사용
- **SDK**: `minSdk = 24`, `targetSdk = 35`, `compileSdk = 35`
- **다크 모드 강제 반전 방지**: `FORCE_DARK_OFF` + `setAlgorithmicDarkeningAllowed(false)` + Light 전용 테마
- **도메인 잠금**: `script.google.com`, `script.googleusercontent.com`, `hdfany.github.io`, `drive.google.com`, `*.googleusercontent.com`, `accounts.google.com` 외 모든 외부 링크 차단
- **뒤로가기 버튼**: `OnBackPressedCallback`으로 웹 기록(`history.pushState`/`popstate`) 우선 뒤로 이동
- **상태바/하단바 겹침 방지**: `WindowInsets` (`systemBars`, `displayCutout`, `ime`) 패딩 적용
- **네트워크 오류 안내**: 메인 페이지 로드 실패 시 한국어 안내 및 `다시 시도` 버튼 표시

## GitHub Actions로 APK 자동 빌드 (클릭 몇 번으로 완료)
1. 이 압축 파일(`SeohoVoca_Android_Project.zip`)의 압축을 풉니다.
2. GitHub의 `Hdfany/Seoho_Voca` 저장소(또는 새 비공개/공개 저장소)에 폴더 안의 파일들을 모두 업로드(커밋)합니다.
   - `.github/workflows/build-apk.yml` 숨김 폴더가 반드시 포함되어야 합니다.
3. GitHub 저장소 상단 **Actions** 탭 → **Build SeohoVoca APK** 선택 → **Run workflow** 버튼을 누릅니다.
4. 약 1~2분 후 초록색 체크가 뜨면 해당 실행 기록을 열고 하단 **Artifacts**에서 **`SeohoVoca-APK`**를 다운로드합니다.
5. 압축을 풀면 설치 가능한 **`SeohoVoca.apk`**가 나옵니다.

## 서호 폰 설치 방법 (패밀리 링크)
1. 부모님 폰의 **Family Link 앱** → 서호 기기 → **컨트롤 / 기기 설정** → **알 수 없는 앱 설치** 허용(임시).
2. `SeohoVoca.apk`를 서호 폰으로 전송 후 실행하여 설치합니다.
3. 설치가 끝나면 보안을 위해 Family Link에서 **알 수 없는 앱 설치**를 다시 **차단**으로 되돌립니다.
