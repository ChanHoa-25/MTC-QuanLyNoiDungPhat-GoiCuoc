import { useLocation } from "react-router-dom";

import { SYSTEM_ROUTES } from "../../../constants/route.constants";

import DeviceReport from "./components/DeviceReport/DeviceReport";
import BroadcastReport from "./components/BroadcastReport/BroadcastReport";
import SourceReport from "./components/SourceReport/SourceReport";
import StorageReport from "./components/StorageReport/StorageReport";
import RevenueReport from "./components/RevenueReport/RevenueReport";

import "./ReportsPage.css";

function ReportsPage() {
  const { pathname } = useLocation();

  const renderReport = () => {
    switch (pathname) {
      case SYSTEM_ROUTES.REPORTS_BROADCASTS:
        return <BroadcastReport />;

      case SYSTEM_ROUTES.REPORTS_SOURCES:
        return <SourceReport />;

      case SYSTEM_ROUTES.REPORTS_STORAGE:
        return <StorageReport />;

      case SYSTEM_ROUTES.REPORTS_REVENUE:
        return <RevenueReport />;

      case SYSTEM_ROUTES.REPORTS_DEVICES:
      default:
        return <DeviceReport />;
    }
  };

  return <div className="system-reports-page">{renderReport()}</div>;
}

export default ReportsPage;
