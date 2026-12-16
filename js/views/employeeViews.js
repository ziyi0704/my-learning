(function ($) {
  'use strict';

  var CyberHR = window.CyberHR;
  var Service = CyberHR.Service;
  var esc = CyberHR.Utils.escapeHtml;
  var attendanceLabels = { normal: '正常', late: '遲到', absent: '缺勤', leave: '請假' };
  var leaveLabels = { annual: '特休', sick: '病假', personal: '事假' };
  var approvalLabels = { pending: '待審核', approved: '已核准', rejected: '已駁回' };
  var paymentLabels = { pending: '待發放', issued: '已發放' };

  function label(map, value) { return esc(map[value] || value); }
  function money(value) { return esc(Number(value).toLocaleString('zh-TW')); }
  function own(rows, id) { return rows.filter(function (row) { return Number(row.employee_id) === Number(id); }); }
  function dateString() {
    var date = new Date();
    return date.getFullYear() + '-' + ('0' + (date.getMonth() + 1)).slice(-2) + '-' + ('0' + date.getDate()).slice(-2);
  }
  function heading(title, description) {
    return '<div class="mb-4"><h1 class="h3 fw-bold">' + esc(title) + '</h1><p class="text-secondary mb-0">' + esc(description) + '</p></div>';
  }
  function emptyRow(columns, text) { return '<tr><td colspan="' + columns + '" class="text-center text-secondary py-4">' + esc(text) + '</td></tr>'; }
  function table(headers, rows, empty) {
    return '<div class="tech-card table-responsive"><table class="table table-tech align-middle mb-0"><thead><tr>' +
      headers.map(function (header) { return '<th scope="col" class="px-3 py-3">' + esc(header) + '</th>'; }).join('') +
      '</tr></thead><tbody>' + (rows || emptyRow(headers.length, empty)) + '</tbody></table></div>';
  }

  function dashboard(id) {
    return $.when(Service.getEmployee(id), Service.getAttendances({ employee_id: id, month: dateString().slice(0, 7) }),
      Service.getPayrolls({ employee_id: id, payment_status: 'issued' })).then(function (employeeRes, attendanceRes, payrollRes) {
      var employee = employeeRes.data;
      if (Number(employee.id) !== Number(id)) { throw new Error('無法讀取本人資料'); }
      var attendance = own(attendanceRes.data, id).filter(function (row) { return row.work_date.slice(0, 7) === dateString().slice(0, 7); });
      var payrolls = own(payrollRes.data, id).filter(function (row) { return row.payment_status === 'issued'; })
        .sort(function (a, b) { return b.pay_month.localeCompare(a.pay_month); });
      var latest = payrolls[0];
      return heading('個人工作台', '掌握您的個人資料、出勤與薪資資訊') +
        '<div class="row g-3 mb-4">' +
        '<div class="col-md-4"><div class="tech-card p-4 h-100"><div class="text-secondary">本月出勤天數</div><div class="kpi-value font-mono">' + esc(attendance.filter(function (a) { return a.status === 'normal' || a.status === 'late'; }).length) + '</div><div class="small text-secondary">遲到 <span class="font-mono">' + esc(attendance.filter(function (a) { return a.status === 'late'; }).length) + '</span> 次</div></div></div>' +
        '<div class="col-md-4"><div class="tech-card p-4 h-100"><div class="text-secondary">剩餘特休天數</div><div class="kpi-value font-mono">' + esc(employee.annual_leave_quota) + '</div><div class="small text-secondary">天</div></div></div>' +
        '<div class="col-md-4"><div class="tech-card p-4 h-100"><div class="text-secondary">最新薪資發放</div>' + (latest ? '<div class="fs-4 fw-bold font-mono mt-2">NT$ ' + money(latest.net_pay) + '</div><div class="small text-secondary"><span class="font-mono">' + esc(latest.pay_month) + '</span> · 已發放</div>' : '<div class="mt-3 text-secondary">尚無已發放薪資</div>') + '</div></div></div>' +
        '<section class="tech-card p-4"><h2 class="h5 mb-3">個人基本資料</h2><div class="row g-3">' +
        [['姓名', employee.name], ['工號', employee.emp_code], ['部門', employee.department], ['職稱', employee.role], ['電子郵件', employee.email], ['到職日期', employee.join_date]].map(function (item, index) {
          return '<div class="col-sm-6 col-lg-4"><div class="small text-secondary">' + esc(item[0]) + '</div><div class="' + (index === 1 || index === 5 ? 'font-mono' : '') + '">' + esc(item[1]) + '</div></div>';
        }).join('') + '</div></section>';
    });
  }

  function attendance(id) {
    return Service.getAttendances({ employee_id: id }).then(function (res) {
      var rows = own(res.data, id);
      var today = rows.filter(function (a) { return a.work_date === dateString(); })[0];
      return heading('線上打卡', '選擇工作地點並查詢個人出勤紀錄') +
        '<section class="tech-card p-4 mb-4"><h2 class="h5">今日打卡</h2><p class="text-secondary small">超過 09:00:00 上班打卡將標記為遲到。</p><div class="d-flex flex-wrap align-items-end gap-3">' +
        '<div><label for="clockLocation" class="form-label">工作地點</label><select id="clockLocation" class="form-select"><option value="office">辦公室</option><option value="remote">遠端</option></select></div>' +
        '<button type="button" id="clockIn" class="btn btn-neon"' + (today ? ' disabled' : '') + '>上班打卡</button>' +
        '<button type="button" id="clockOut" class="btn btn-outline-neon"' + (!today || today.clock_out || !today.clock_in ? ' disabled' : '') + '>下班打卡</button>' +
        '<span class="text-secondary small">' + (today ? '今日上班：<span class="font-mono">' + esc(today.clock_in || '—') + '</span>　下班：<span class="font-mono">' + esc(today.clock_out || '—') + '</span>' : '今日尚未打卡') + '</span></div></section>' +
        '<h2 class="h5 mb-3">歷史出勤紀錄</h2>' + table(['日期', '上班', '下班', '地點', '狀態'], rows.map(function (a) {
          return '<tr><td class="px-3 font-mono">' + esc(a.work_date) + '</td><td class="px-3 font-mono">' + esc(a.clock_in || '—') + '</td><td class="px-3 font-mono">' + esc(a.clock_out || '—') + '</td><td class="px-3">' + label({ office: '辦公室', remote: '遠端' }, a.location) + '</td><td class="px-3">' + label(attendanceLabels, a.status) + '</td></tr>';
        }).join(''), '尚無出勤紀錄');
    });
  }

  function leaves(id) {
    return Service.getLeaves({ employee_id: id }).then(function (res) {
      var rows = own(res.data, id);
      return heading('線上請假申請', '送出假單後可在此查詢簽核狀態') +
        '<div class="d-flex justify-content-end mb-3"><button type="button" class="btn btn-neon" data-bs-toggle="modal" data-bs-target="#leaveModal"><i class="fa-solid fa-plus me-2"></i>新增請假申請</button></div>' +
        table(['假別', '開始日期', '結束日期', '天數', '事由', '狀態'], rows.map(function (l) {
          return '<tr><td class="px-3">' + label(leaveLabels, l.leave_type) + '</td><td class="px-3 font-mono">' + esc(l.start_date) + '</td><td class="px-3 font-mono">' + esc(l.end_date) + '</td><td class="px-3 font-mono">' + esc(l.days) + '</td><td class="px-3">' + esc(l.reason) + '</td><td class="px-3">' + label(approvalLabels, l.approval_status) + '</td></tr>';
        }).join(''), '尚無請假紀錄');
    });
  }

  function payrolls(id) {
    return Service.getPayrolls({ employee_id: id }).then(function (res) {
      var rows = own(res.data, id);
      return heading('我的電子薪資單', '查詢本人薪資紀錄並預覽或列印薪資單') +
        table(['薪資月份', '憑證編號', '實發金額', '狀態', '操作'], rows.map(function (p) {
          return '<tr><td class="px-3 font-mono">' + esc(p.pay_month) + '</td><td class="px-3 font-mono">' + esc(p.payroll_code) + '</td><td class="px-3 font-mono">NT$ ' + money(p.net_pay) + '</td><td class="px-3">' + label(paymentLabels, p.payment_status) + '</td><td class="px-3"><button type="button" class="btn btn-outline-neon btn-sm preview-payslip" data-id="' + esc(p.id) + '">預覽</button></td></tr>';
        }).join(''), '尚無薪資紀錄');
    });
  }

  CyberHR.EmployeeViews = { dashboard: dashboard, attendance: attendance, leaves: leaves, payrolls: payrolls, payslip: CyberHR.Payslip.render };
})(jQuery);
