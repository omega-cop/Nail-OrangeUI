import { FirebaseError, initializeApp } from 'firebase/app';
import { browserPopupRedirectResolver, getAdditionalUserInfo, initializeAuth, inMemoryPersistence, signInWithPopup } from 'firebase/auth';
import { PROD_PROJECT_ID, requireProdOrigin, type getProdFirebaseOptions } from '../lib/firebaseConfig.ts';
import { googleProvider } from '../lib/googleProvider.ts';
import '@fontsource/bai-jamjuree/vietnamese-400.css';
import '@fontsource/bai-jamjuree/vietnamese-700.css';
import '@fontsource/bai-jamjuree/latin-400.css';
import '@fontsource/bai-jamjuree/latin-700.css';
import './style.css';

declare const __GOOGLE_LOGIN_OPTIONS__: ReturnType<typeof getProdFirebaseOptions>;
const button = document.querySelector<HTMLButtonElement>('#google')!;
const instructions = document.querySelector<HTMLElement>('#instructions')!;
const status = document.querySelector<HTMLElement>('#status')!;

try {
  requireProdOrigin(location.origin);
  if (__GOOGLE_LOGIN_OPTIONS__.projectId !== PROD_PROJECT_ID) throw new Error('Unexpected project.');
  const auth = initializeAuth(initializeApp(__GOOGLE_LOGIN_OPTIONS__), {
    persistence: inMemoryPersistence,
    popupRedirectResolver: browserPopupRedirectResolver,
  });
  auth.languageCode = 'vi';
  button.disabled = false;
  button.addEventListener('click', async () => {
    button.disabled = true;
    status.textContent = 'Đang chờ xác nhận từ Google…';
    try {
      const result = await signInWithPopup(auth, googleProvider());
      if (!result.user.emailVerified || !result.user.email) {
        status.textContent = 'Hãy chọn tài khoản Google có email đã xác minh.';
        return;
      }
      instructions.textContent = result.user.email;
      status.textContent = getAdditionalUserInfo(result)?.isNewUser
        ? 'Tạo tài khoản thành công. Tài khoản đang chờ kích hoạt.'
        : 'Đăng nhập thành công. Tài khoản đang chờ kích hoạt.';
      button.hidden = true;
    } catch (error) {
      const code = error instanceof FirebaseError ? error.code : '';
      status.textContent = code === 'auth/popup-blocked'
        ? 'Safari đang chặn cửa sổ Google. Cho phép cửa sổ bật lên rồi thử lại.'
        : code === 'auth/popup-closed-by-user' ? 'Cửa sổ Google đã đóng. Bạn có thể thử lại.'
          : 'Chưa đăng nhập được. Kiểm tra kết nối và thử lại.';
    } finally {
      button.disabled = false;
    }
  });
} catch {
  status.textContent = 'Mở trang đăng nhập tại nail--prod.web.app để tiếp tục.';
}
