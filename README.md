# Limtochess

## Windows에서 실행하기

프로젝트 폴더에서 `dev.cmd`를 더블클릭하면 로컬 서버와 브라우저가 열린다.
종료하려면 서버 창에서 Ctrl+C를 누른다. 서버는 이 PC에서만 접속할 수 있다.

PowerShell에서 `.\dev.cmd check`를 실행하면 테스트, 타입 검사, 배포용 빌드를 순서대로 진행한다.
빌드 결과는 `dist/`에 만든다.

## 첫 예제

시드를 42에서 43으로 바꾸고 실행한 다음 42로 되돌려 본다. 처음의 숫자 여섯 개가 다시 나온다.
이 예제는 나중에 같은 조건으로 오류를 재현할 때 쓸 수 있다. 실제 게임의 난수 저장 정책은 미정이다.

- `src/main.ts`에서 입력과 화면 갱신을 처리한다. 함수 옆의 `: void`는 반환값이 없다는 뜻이다.
- `src/core/random.ts`의 `createRandom(seed: number)`는 숫자를 받아 난수를 한 개씩 만드는 함수를 반환한다.
- `tests/random.test.ts`는 브라우저 없이 난수 함수를 검사한다.

## 도구

Node.js는 개발 도구를 실행하고, npm은 프로젝트 패키지를 관리한다.
Vite는 브라우저에서 실행할 JavaScript를 만든다. TypeScript의 `tsc --noEmit`은 코드의 타입만 검사한다.
Vitest는 자동 테스트를 실행한다.

이 PC에서는 `.tools/` 안에 설치한 Node.js 24와 npm을 실행 스크립트에서 사용한다.
일반 터미널의 환경 변수는 바꾸지 않는다. Git에는 설치 파일과 빌드 결과를 넣지 않는다.
다른 PC에서는 Node.js 24와 npm을 설치한 뒤 프로젝트 폴더에서 `npm ci`와 `npm run dev`를 실행한다.
