(function () {
  'use strict';

  var CyberHR = window.CyberHR;
  var esc = CyberHR.Utils.escapeHtml;
  var paymentLabels = { pending: '待發放', issued: '已發放' };
  function money(value) { return esc(Number(value).toLocaleString('zh-TW')); }

  function render(payroll, employee) {
    var items = [['本薪', payroll.base_salary], ['伙食津貼', payroll.meal_allowance], ['加班費', payroll.overtime_pay], ['獎金', payroll.bonus], ['勞保', payroll.labor_insurance], ['健保', payroll.health_insurance], ['請假扣款', payroll.leave_deduction]];
    return '<article class="payslip p-4"><div class="payslip-heading pb-3 mb-3 d-flex justify-content-between gap-3"><div><div class="payslip-muted small">CYBERHR · 數位憑證</div><h3 class="h4 mb-0">電子薪資單</h3></div><i class="fa-solid fa-shield-halved fs-3" aria-hidden="true"></i></div>' +
      '<div class="row g-2 mb-4"><div class="col-sm-6">姓名：' + esc(employee.name) + '</div><div class="col-sm-6">工號：<span class="font-mono">' + esc(employee.emp_code) + '</span></div><div class="col-sm-6">薪資月份：<span class="font-mono">' + esc(payroll.pay_month) + '</span></div><div class="col-sm-6">憑證編號：<span class="font-mono">' + esc(payroll.payroll_code) + '</span></div><div class="col-sm-6">發放狀態：' + esc(paymentLabels[payroll.payment_status] || payroll.payment_status) + '</div><div class="col-sm-6">發放時間：<span class="font-mono">' + esc(payroll.issued_at || '尚未發放') + '</span></div></div>' +
      '<table class="table"><tbody>' + items.map(function (item) { return '<tr><th scope="row">' + esc(item[0]) + '</th><td class="text-end font-mono">NT$ ' + money(item[1]) + '</td></tr>'; }).join('') +
      '<tr><th scope="row">應發總額</th><td class="text-end font-mono">NT$ ' + money(payroll.gross_pay) + '</td></tr><tr><th scope="row">扣款總額</th><td class="text-end font-mono">NT$ ' + money(payroll.total_deductions) + '</td></tr></tbody></table>' +
      '<div class="payslip-total d-flex justify-content-between pt-3 fw-bold"><span>實發金額</span><span class="font-mono">NT$ ' + money(payroll.net_pay) + '</span></div></article>';
  }

  CyberHR.Payslip = { render: render };
})();
