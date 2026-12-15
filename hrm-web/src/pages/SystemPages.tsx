import { Link } from "react-router-dom";

export const SplashPage = () => <div className="state" style={{ paddingTop: "30vh" }}><span className="spinner" /></div>;

export const NotFoundPage = () => (
  <div className="state"><h1>Không tìm thấy trang</h1><p>Đường dẫn không tồn tại.</p><Link to="/employees">Về trang chính</Link></div>
);

export const ForbiddenPage = () => (
  <div className="state"><h1>Không có quyền truy cập</h1><p>Tài khoản của bạn không được mở màn hình này.</p><Link to="/employees">Về trang chính</Link></div>
);
