import FacilityReport from "./FacilityReport/FacilityReport";
import SourceReport from "./SourceReport/SourceReport";
import DeviceReport from "./DeviceReport/DeviceReport";
import BroadcastReport from "./BroadcastReport/BroadcastReport";
import type { ReportKey } from "./types/report.types";

import "./ReportsPage.css";

const reportComponents = {
  facilities: FacilityReport,
  sources: SourceReport,
  devices: DeviceReport,
  broadcasts: BroadcastReport,
};

function ReportsPage({ report }: { report: ReportKey }) {
  const Report = reportComponents[report];

  return (
    <div className="reports-page">
      <div className="reports-page__content">
        <Report />
      </div>
    </div>
  );
}

export default ReportsPage;
