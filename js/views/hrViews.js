(function ($) {
  'use strict';

  var CyberHR = window.CyberHR;
  var esc = CyberHR.Utils.escapeHtml;
  var statusLabels = { active: '在職', probation: '試用', resigned: '離職／停用' };
  var attendanceLabels = { normal: '正常', late: '遲到', absent: '缺勤', leave: '請假', missing: '未打卡' };
  var leaveLabels = { annual: '特休', sick: '病假', personal: '事假' };
  var riskLabels = { high: '高風險', medium: '中風險', low: '低風險' };
  var charts = [];

  function dateString(date) {
    return date.getFullYear() + '-' + ('0' + (date.getMonth() + 1)).slice(-2) + '-' + ('0' + date.getDate()).slice(-2);
  }
  function today() { return dateString(new Date()); }
  function money(n) { return esc(Number(n).toLocaleString('zh-TW')); }
  function active(e) { return e.status === 'active' || e.status === 'probation'; }
  function label(map, value) { return esc(map[value] || value); }
  function employeeById(employees, id) { return employees.filter(function (e) { return Number(e.id) === Number(id); })[0]; }
  function employeeName(employees, id) {
    var employee = employeeById(employees, id);
    return employee ? esc(employee.name) : '員工資料不存在（編號 ' + esc(id) + '）';
  }
  function heading(title, description) { return '<div class="mb-4"><h1 class="h3 fw-bold">' + esc(title) + '</h1><p class="text-secondary mb-0">' + esc(description) + '</p></div>'; }
  function table(headers, rows, empty) {
    return '<div class="tech-card table-responsive"><table class="table table-tech align-middle mb-0"><thead><tr>' +
      headers.map(function (h) { return '<th scope="col" class="px-3 py-3">' + esc(h) + '</th>'; }).join('') +
      '</tr></thead><tbody>' + (rows || '<tr><td class="text-center text-secondary py-4" colspan="' + headers.length + '">' + esc(empty) + '</td></tr>') + '</tbody></table></div>';
  }
  function destroyCharts() {
    charts.forEach(function (chart) { chart.destroy(); });
    charts = [];
  }

  function dashboard(data) {
    var employees = data.employees.filter(active);
    var ids = employees.map(function (e) { return Number(e.id); });
    var todayIds = [];
    data.attendance.forEach(function (a) {
      var id = Number(a.employee_id);
      if (a.work_date === today() && (a.status === 'normal' || a.status === 'late') && a.clock_in && ids.indexOf(id) !== -1 && todayIds.indexOf(id) === -1) { todayIds.push(id); }
    });
    var rate = employees.length ? Math.round(todayIds.length / employees.length * 100) + '%' : '無資料';
    var total = data.payrolls.filter(function (p) { return p.pay_month === today().slice(0, 7); })
      .reduce(function (sum, p) { return sum + Number(p.net_pay); }, 0);
    var pending = data.leaves.filter(function (l) { return l.approval_status === 'pending'; }).length;
    var cards = [['在職及試用人數', employees.length, '人'], ['今日出勤率', rate, '正常及遲到打卡'], ['待簽核假單', pending, '筆'], ['本月薪資總額', 'NT$ ' + money(total), '含待發放']];
    return heading('戰情儀表板', '掌握人力、出勤、假勤與薪資概況') +
      '<div class="row g-3 mb-4">' + cards.map(function (c) {
        return '<div class="col-sm-6 col-xl-3"><div class="tech-card p-4 h-100"><div class="text-secondary">' + esc(c[0]) + '</div><div class="kpi-value font-mono">' + esc(c[1]) + '</div><div class="text-secondary small">' + esc(c[2]) + '</div></div></div>';
      }).join('') + '</div>' +
      '<div id="chartError" class="alert alert-danger d-none" role="alert"></div><div class="row g-3 mb-4">' +
      '<div class="col-lg-5"><section class="tech-card p-4 h-100"><h2 class="h5">部門人數</h2><p class="small text-secondary">在職與試用員工</p><div style="height: 280px"><canvas id="departmentChart" role="img" aria-label="部門人數環形圖"></canvas></div></section></div>' +
      '<div class="col-lg-7"><section class="tech-card p-4 h-100"><h2 class="h5">最近七日出勤趨勢</h2><p class="small text-secondary">每日正常及遲到的不重複打卡人數</p><div style="height: 280px"><canvas id="attendanceChart" role="img" aria-label="最近七日出勤趨勢折線圖"></canvas></div></section></div></div>' +
      '<section class="tech-card p-4"><h2 class="h5">AI 離職風險預警面板</h2><p class="text-secondary small">Python 數據引擎介面 · ' + (CyberHR.Config.USE_MOCK ? '模擬分析結果僅供參考' : '分析結果僅供參考') + '</p><div class="row g-3">' +
      (data.risks.length ? data.risks.map(function (r) {
        var riskClass = r.risk_level === 'high' ? 'risk-card-high' : r.risk_level === 'medium' ? 'risk-card-medium' : '';
        return '<div class="col-md-6"><div class="tech-card p-3 h-100 ' + riskClass + '"><div class="d-flex justify-content-between gap-2"><strong>' + employeeName(data.employees, r.employee_id) + '</strong><span class="font-mono">' + esc(r.risk_score) + ' / 100</span></div><div class="text-secondary small my-2">' + label(riskLabels, r.risk_level) + '</div><ul class="mb-0 small">' + r.key_factors.map(function (factor) { return '<li>' + esc(factor) + '</li>'; }).join('') + '</ul></div></div>';
      }).join('') : '<p class="text-secondary mb-0">目前沒有風險預測資料。</p>') + '</div></section>';
  }

  function mountCharts(data) {
    destroyCharts();
    if (typeof window.Chart !== 'function') {
      $('#chartError').text('圖表載入失敗，請確認 Chart.js CDN 及網路連線。').removeClass('d-none');
      return;
    }
    var departments = Object.create(null);
    data.employees.filter(active).forEach(function (e) { departments[e.department] = (departments[e.department] || 0) + 1; });
    var days = [];
    for (var i = 6; i >= 0; i--) {
      var date = new Date();
      date.setDate(date.getDate() - i);
      days.push(dateString(date));
    }
    function count(date, status) {
      var unique = [];
      data.attendance.forEach(function (a) {
        if (a.work_date === date && a.status === status && a.clock_in && unique.indexOf(a.employee_id) === -1) { unique.push(a.employee_id); }
      });
      return unique.length;
    }
    try {
      charts.push(new window.Chart(document.getElementById('departmentChart'), {
        type: 'doughnut', data: { labels: Object.keys(departments), datasets: [{ data: Object.keys(departments).map(function (d) { return departments[d]; }), backgroundColor: ['#00f0ff', '#38bdf8', '#10b981', '#f59e0b', '#a78bfa', '#f472b6', '#fb923c'] }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: '#cbd5e1' } } } }
      }));
      charts.push(new window.Chart(document.getElementById('attendanceChart'), {
        type: 'line', data: { labels: days, datasets: [
          { label: '正常', data: days.map(function (day) { return count(day, 'normal'); }), borderColor: '#10b981', tension: 0.3 },
          { label: '遲到', data: days.map(function (day) { return count(day, 'late'); }), borderColor: '#f59e0b', tension: 0.3 }
        ] },
        options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, ticks: { precision: 0, color: '#94a3b8' } }, x: { ticks: { color: '#94a3b8' } } }, plugins: { legend: { labels: { color: '#cbd5e1' } } } }
      }));
    } catch (error) {
      destroyCharts();
      $('#chartError').text('圖表顯示失敗：' + error.message).removeClass('d-none');
    }
  }

  function employeeRows(employees, keyword, department) {
    keyword = keyword.trim().toLowerCase();
    var filtered = employees.filter(function (e) {
      return (!department || e.department === department) &&
        (!keyword || [e.name, e.emp_code, e.department, e.role].some(function (v) { return String(v || '').toLowerCase().indexOf(keyword) !== -1; }));
    });
    return table(['工號', '姓名', '部門', '職稱', '狀態', '操作'], filtered.map(function (e) {
      return '<tr class="employee-row" data-id="' + esc(e.id) + '"><td class="px-3 font-mono">' + esc(e.emp_code) + '</td><td class="px-3"><button type="button" class="btn btn-link p-0 employee-details" data-id="' + esc(e.id) + '">' + esc(e.name) + '</button></td><td class="px-3">' + esc(e.department) + '</td><td class="px-3">' + esc(e.role) + '</td><td class="px-3">' + label(statusLabels, e.status) + '</td><td class="px-3 text-nowrap"><button type="button" class="btn btn-outline-neon btn-sm edit-employee me-2" data-id="' + esc(e.id) + '">編輯</button><button type="button" class="btn btn-outline-danger btn-sm deactivate-employee" data-id="' + esc(e.id) + '"' + (e.status === 'resigned' ? ' disabled' : '') + '>停用</button></td></tr>';
    }).join(''), '找不到符合條件的員工');
  }

  function employees(data) {
    var departments = data.employees.map(function (e) { return e.department; }).filter(function (d, i, all) { return all.indexOf(d) === i; }).sort();
    return heading('員工檔案庫', '查詢及維護員工資料；停用保留所有關聯紀錄') +
      '<div class="d-flex flex-wrap gap-2 mb-3"><label class="visually-hidden" for="employeeSearch">搜尋員工</label><input id="employeeSearch" class="form-control" style="max-width: 18rem" placeholder="搜尋姓名、工號、部門或職稱"><label class="visually-hidden" for="departmentFilter">篩選部門</label><select id="departmentFilter" class="form-select" style="max-width: 14rem"><option value="">全部部門</option>' +
      departments.map(function (d) { return '<option value="' + esc(d) + '">' + esc(d) + '</option>'; }).join('') +
      '</select><button type="button" id="addEmployee" class="btn btn-neon ms-auto">新增員工</button></div><div id="employeeTable">' + employeeRows(data.employees, '', '') + '</div>';
  }

  function employeeDetails(employee) {
    return '<dl>' + [['工號', employee.emp_code], ['姓名', employee.name], ['部門', employee.department], ['職稱', employee.role], ['電子郵件', employee.email], ['狀態', statusLabels[employee.status] || employee.status], ['系統角色', { admin: '管理員', hr: '人資', employee: '一般員工' }[employee.system_role] || employee.system_role], ['到職日期', employee.join_date], ['本薪', 'NT$ ' + Number(employee.base_salary).toLocaleString('zh-TW')], ['剩餘特休天數', employee.annual_leave_quota]].map(function (item, i) {
      return '<dt class="text-secondary small">' + esc(item[0]) + '</dt><dd class="mb-3' + ([0, 7, 8, 9].indexOf(i) !== -1 ? ' font-mono' : '') + '">' + esc(item[1]) + '</dd>';
    }).join('') + '</dl>';
  }

  function attendanceRows(data, abnormal) {
    var rows = data.employees.filter(active).map(function (e) {
      var record = data.attendance.filter(function (a) { return Number(a.employee_id) === Number(e.id) && a.work_date === today(); })[0];
      var approvedLeave = data.leaves.some(function (leave) {
        return Number(leave.employee_id) === Number(e.id) && leave.approval_status === 'approved' &&
          leave.start_date <= today() && leave.end_date >= today();
      });
      return { employee: e, record: record, status: record ? record.status : approvedLeave ? 'leave' : 'missing' };
    }).filter(function (r) { return !abnormal || ['late', 'absent', 'missing'].indexOf(r.status) !== -1; });
    return table(['工號', '姓名', '部門', '上班', '下班', '地點', '狀態'], rows.map(function (r) {
      var a = r.record || {};
      return '<tr><td class="px-3 font-mono">' + esc(r.employee.emp_code) + '</td><td class="px-3">' + esc(r.employee.name) + '</td><td class="px-3">' + esc(r.employee.department) + '</td><td class="px-3 font-mono">' + esc(a.clock_in || '—') + '</td><td class="px-3 font-mono">' + esc(a.clock_out || '—') + '</td><td class="px-3">' + (a.location ? label({ office: '辦公室', remote: '遠端' }, a.location) : '—') + '</td><td class="px-3">' + label(attendanceLabels, r.status) + '</td></tr>';
    }).join(''), '沒有符合條件的出勤資料');
  }
  function attendance(data) {
    return heading('出勤監控中心', '今日在職與試用員工狀態（未打卡亦列出）') +
      '<div class="d-flex flex-wrap align-items-center gap-3 mb-3"><div class="form-check"><input class="form-check-input" type="checkbox" id="abnormalOnly"><label class="form-check-label" for="abnormalOnly">只顯示遲到、缺勤或未打卡</label></div><button type="button" id="exportAttendance" class="btn btn-outline-neon ms-auto">匯出出勤 Excel（Python 引擎）</button></div><div id="attendanceTable">' + attendanceRows(data, false) + '</div>';
  }
  function leaves(data) {
    var pending = data.leaves.filter(function (l) { return l.approval_status === 'pending'; });
    return heading('假勤簽核中心', '審核待處理假單') +
      table(['員工', '假別', '開始日期', '結束日期', '天數', '事由', '操作'], pending.map(function (l) {
        return '<tr><td class="px-3">' + employeeName(data.employees, l.employee_id) + '</td><td class="px-3">' + label(leaveLabels, l.leave_type) + '</td><td class="px-3 font-mono">' + esc(l.start_date) + '</td><td class="px-3 font-mono">' + esc(l.end_date) + '</td><td class="px-3 font-mono">' + esc(l.days) + '</td><td class="px-3">' + esc(l.reason) + '</td><td class="px-3 text-nowrap"><button type="button" class="btn btn-outline-success btn-sm review-leave me-2" data-id="' + esc(l.id) + '" data-decision="approved">核准</button><button type="button" class="btn btn-outline-danger btn-sm review-leave" data-id="' + esc(l.id) + '" data-decision="rejected">駁回</button></td></tr>';
      }).join(''), '目前沒有待簽核假單');
  }
  function payrolls(data, month) {
    return heading('薪資結算與發放', '僅顯示所選月份既有薪資單；已發放單據無法編輯') +
      '<div class="alert alert-warning">獎金視為全勤獎金。同步時，當月有已核准事假或病假者，其待發放薪資單的獎金將歸零且無法自動復原；手動調整後再次同步仍會歸零。</div>' +
      '<div class="d-flex flex-wrap align-items-end gap-2 mb-3"><div><label for="payMonth" class="form-label">薪資月份</label><input id="payMonth" type="month" class="form-control font-mono" value="' + esc(month) + '"></div><button type="button" id="syncPayroll" class="btn btn-outline-neon">同步假勤並自動試算</button><button type="button" id="issuePayroll" class="btn btn-neon">發放勾選薪資單</button></div>' +
      table(['勾選', '員工', '憑證編號', '應發', '扣款', '實發', '狀態', '操作'], data.payrolls.filter(function (p) { return p.pay_month === month; }).map(function (p) {
        var pending = p.payment_status === 'pending';
        return '<tr><td class="px-3">' + (pending ? '<input type="checkbox" class="form-check-input select-payroll" aria-label="勾選 ' + esc(p.payroll_code) + '" value="' + esc(p.id) + '">' : '—') + '</td><td class="px-3">' + employeeName(data.employees, p.employee_id) + '</td><td class="px-3 font-mono">' + esc(p.payroll_code) + '</td><td class="px-3 font-mono">' + money(p.gross_pay) + '</td><td class="px-3 font-mono">' + money(p.total_deductions) + '</td><td class="px-3 font-mono">' + money(p.net_pay) + '</td><td class="px-3">' + label({ pending: '待發放', issued: '已發放' }, p.payment_status) + '</td><td class="px-3 text-nowrap"><button type="button" class="btn btn-outline-neon btn-sm edit-payroll me-2" data-id="' + esc(p.id) + '"' + (pending ? '' : ' disabled') + '>調整</button><button type="button" class="btn btn-outline-neon btn-sm preview-payroll" data-id="' + esc(p.id) + '">預覽</button></td></tr>';
      }).join(''), '此月份尚無薪資單');
  }
  CyberHR.HRViews = {
    today: today, employeeById: employeeById, dashboard: dashboard, mountCharts: mountCharts, destroyCharts: destroyCharts,
    employees: employees, employeeRows: employeeRows, employeeDetails: employeeDetails,
    attendance: attendance, attendanceRows: attendanceRows, leaves: leaves, payrolls: payrolls
  };
})(jQuery);
