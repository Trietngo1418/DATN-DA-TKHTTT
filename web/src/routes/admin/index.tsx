// Web quản trị (`/admin/*`, AD-25): vỏ theo vai trò và các màn con. Route con khai bằng <Routes> lồng
// trong gói tải lười của khu, nên `router.tsx` không phải đổi khi thêm màn.
import type { ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router";
import { NAV_TEXT as N } from "@/copy/admin";
import { Alerts } from "./alerts/Alerts";
import { Stations } from "./catalog/Stations";
import { Tariffs } from "./catalog/Tariffs";
import { Zones } from "./catalog/Zones";
import { DamageReports } from "./damage/DamageReports";
import { FleetMap } from "./fleet/FleetMap";
import { ADMIN_PATHS, type Perm } from "./nav";
import { Pending } from "./Pending";
import { AuditLog } from "./people/AuditLog";
import { Operations } from "./reports/Operations";
import { Revenue } from "./reports/Revenue";
import { Settings } from "./settings/Settings";
import { AdminShell, RequirePerms } from "./shell";

function gate(perms: readonly Perm[], screen: ReactNode) {
  return <RequirePerms perms={perms}>{screen}</RequirePerms>;
}

export default function AdminArea() {
  return (
    <Routes>
      <Route element={<AdminShell />}>
        <Route index element={gate(["fleet.view"], <FleetMap />)} />
        <Route path="canh-bao" element={gate(["alert.handle"], <Alerts />)} />
        <Route path="xe" element={gate(["vehicles.view"], <Pending title={N.vehicles} />)} />
        <Route
          path="nguy-co-hong"
          element={gate(["forecast.view"], <Pending title={N.failureRisk} />)}
        />
        <Route path="bao-hong" element={gate(["damage.handle"], <DamageReports />)} />
        <Route path="chuyen" element={gate(["trips.view"], <Pending title={N.trips} />)} />
        <Route path="nguoi-thue" element={gate(["renters.view"], <Pending title={N.renters} />)} />
        <Route path="bao-cao">
          <Route index element={gate(["reports.ops"], <Operations />)} />
          <Route path="doanh-thu" element={gate(["reports.revenue"], <Revenue />)} />
          <Route
            path="nhom-hanh-vi"
            element={gate(["behavior.view"], <Pending title={N.reports} />)}
          />
          <Route path="*" element={<Navigate to={ADMIN_PATHS.reports} replace />} />
        </Route>
        <Route
          path="tien"
          element={gate(["complaint.decide", "wallet.manage"], <Pending title={N.money} />)}
        />
        <Route path="danh-muc">
          <Route index element={<Navigate to={ADMIN_PATHS.stations} replace />} />
          <Route path="bai-xe" element={gate(["fleet.view"], <Stations />)} />
          <Route path="vung" element={gate(["fleet.view"], <Zones />)} />
          <Route path="bang-gia" element={gate(["fleet.view"], <Tariffs />)} />
          <Route path="*" element={<Navigate to={ADMIN_PATHS.stations} replace />} />
        </Route>
        <Route path="tai-khoan">
          <Route index element={<Navigate to={ADMIN_PATHS.auditLog} replace />} />
          <Route path="nhat-ky" element={gate(["audit.view"], <AuditLog />)} />
          <Route path="*" element={gate(["staff.manage"], <Pending title={N.people} />)} />
        </Route>
        <Route path="cau-hinh" element={gate(["settings.manage"], <Settings />)} />
        <Route
          path="gia-lap"
          element={gate(["simulator.control"], <Pending title={N.simulator} />)}
        />
        <Route path="*" element={<Navigate to={ADMIN_PATHS.fleetMap} replace />} />
      </Route>
    </Routes>
  );
}
