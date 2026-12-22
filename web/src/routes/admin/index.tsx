// Web quản trị (`/admin/*`, AD-25): vỏ theo vai trò và các màn con. Route con khai bằng <Routes> lồng
// trong gói tải lười của khu, nên `router.tsx` không phải đổi khi thêm màn.
import type { ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { Stations } from "./catalog/Stations";
import { Tariffs } from "./catalog/Tariffs";
import { Zones } from "./catalog/Zones";
import { FleetMap } from "./fleet/FleetMap";
import { Jobs } from "./jobs/Jobs";
import { Complaints } from "./money/Complaints";
import { ADMIN_PATHS, type Perm } from "./nav";
import { AuditLog } from "./people/AuditLog";
import { StaffAccounts } from "./people/StaffAccounts";
import { RenterProfile } from "./renters/RenterProfile";
import { Renters } from "./renters/Renters";
import { Behavior } from "./reports/Behavior";
import { Operations } from "./reports/Operations";
import { Revenue } from "./reports/Revenue";
import { FailureRisk } from "./risk/FailureRisk";
import { Settings } from "./settings/Settings";
import { AdminShell, RequirePerms } from "./shell";
import { DriveScreen } from "./simulator/drive/DriveScreen";
import { Simulator } from "./simulator/Simulator";
import { TripDetail } from "./trips/TripDetail";
import { Trips } from "./trips/Trips";
import { VehicleDetail } from "./vehicles/VehicleDetail";
import { Vehicles } from "./vehicles/Vehicles";

function gate(perms: readonly Perm[], screen: ReactNode) {
  return <RequirePerms perms={perms}>{screen}</RequirePerms>;
}

/** Cảnh báo và Phiếu hỏng gộp thành Việc cần làm (22/12): đường dẫn cũ vẫn mở đúng phiếu. */
function ToJobs() {
  return <Navigate to={{ pathname: ADMIN_PATHS.jobs, search: useLocation().search }} replace />;
}

export default function AdminArea() {
  return (
    <Routes>
      <Route element={<AdminShell />}>
        <Route index element={gate(["fleet.view"], <FleetMap />)} />
        <Route path="viec-can-lam" element={gate(["alert.handle", "damage.handle"], <Jobs />)} />
        <Route path="canh-bao" element={<ToJobs />} />
        <Route path="bao-hong" element={<ToJobs />} />
        <Route path="xe">
          <Route index element={gate(["vehicles.view"], <Vehicles />)} />
          <Route path=":id" element={gate(["vehicles.view"], <VehicleDetail />)} />
        </Route>
        <Route path="nguy-co-hong" element={gate(["forecast.view"], <FailureRisk />)} />
        <Route path="chuyen">
          <Route index element={gate(["trips.view"], <Trips />)} />
          <Route path=":id" element={gate(["trips.view"], <TripDetail />)} />
        </Route>
        <Route path="nguoi-thue">
          <Route index element={gate(["renters.view"], <Renters />)} />
          <Route path=":id" element={gate(["renters.view"], <RenterProfile />)} />
        </Route>
        <Route path="bao-cao">
          <Route index element={gate(["reports.ops"], <Operations />)} />
          <Route path="doanh-thu" element={gate(["reports.revenue"], <Revenue />)} />
          <Route path="nhom-hanh-vi" element={gate(["behavior.view"], <Behavior />)} />
          <Route path="*" element={<Navigate to={ADMIN_PATHS.reports} replace />} />
        </Route>
        <Route path="tien" element={gate(["complaint.decide", "wallet.manage"], <Complaints />)} />
        <Route path="danh-muc">
          <Route index element={<Navigate to={ADMIN_PATHS.stations} replace />} />
          <Route path="bai-xe" element={gate(["fleet.view"], <Stations />)} />
          <Route path="vung" element={gate(["fleet.view"], <Zones />)} />
          <Route path="bang-gia" element={gate(["fleet.view"], <Tariffs />)} />
          <Route path="*" element={<Navigate to={ADMIN_PATHS.stations} replace />} />
        </Route>
        <Route path="tai-khoan">
          <Route index element={<Navigate to={ADMIN_PATHS.staffAccounts} replace />} />
          <Route path="nhan-vien" element={gate(["staff.manage"], <StaffAccounts />)} />
          <Route path="nhat-ky" element={gate(["audit.view"], <AuditLog />)} />
          <Route path="*" element={<Navigate to={ADMIN_PATHS.staffAccounts} replace />} />
        </Route>
        <Route path="cau-hinh" element={gate(["settings.manage"], <Settings />)} />
        <Route path="gia-lap">
          <Route index element={gate(["simulator.control"], <Simulator />)} />
          <Route path="lai/:code" element={gate(["simulator.control"], <DriveScreen />)} />
        </Route>
        <Route path="*" element={<Navigate to={ADMIN_PATHS.fleetMap} replace />} />
      </Route>
    </Routes>
  );
}
