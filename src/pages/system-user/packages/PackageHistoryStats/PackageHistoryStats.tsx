import "./PackageHistoryStats.css";

interface PackageHistoryStatsProps {
  totalTransactions: string;
  totalPaidInvoiceAmount: string;
}

function PackageHistoryStats({
  totalTransactions,
  totalPaidInvoiceAmount,
}: PackageHistoryStatsProps) {
  return (
    <div className="package-history-stats">
      <div className="package-history-stat-card package-history-stat-card--pink">
        <div className="package-history-stat-value">{totalTransactions}</div>

        <div className="package-history-stat-label">Tổng số giao dịch</div>
      </div>

      <div className="package-history-stat-card package-history-stat-card--blue">
        <div
          className="package-history-stat-value"
          data-long={totalPaidInvoiceAmount.length > 6 ? "true" : undefined}>
          <span className="package-history-stat-amount">{totalPaidInvoiceAmount}</span>
          {totalPaidInvoiceAmount !== "—" && (
            <span className="package-history-stat-currency">VND</span>
          )}
        </div>

        <div
          className="package-history-stat-label"
          title="Tổng số tiền trên các hóa đơn gia hạn đã thanh toán">
          Tổng doanh thu
        </div>
      </div>
    </div>
  );
}

export default PackageHistoryStats;
