// Link cũ của màn Chọn điểm đến (`/app/diem-den/<mã xe>`): giờ nơi đến chọn ở màn đầu, trước khi mở khóa.
import { Navigate, useParams } from "react-router";
import { homePath } from "./paths";

export default function Destination() {
  return <Navigate to={homePath({ xe: useParams().code })} replace />;
}
