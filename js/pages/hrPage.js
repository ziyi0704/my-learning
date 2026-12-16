(function ($) {
  'use strict';

  var CyberHR = window.CyberHR;
  var Service = CyberHR.Service;
  var Views = CyberHR.HRViews;
  var currentView;
  var currentData;
  var month = Views.today().slice(0, 7);
  var renderVersion = 0;
  var employeeEditing = null;
  var payrollEditing = null;
  var busy = false;

  function notice(message, error) {
    $('#pageNotice').removeClass('d-none alert-danger alert-success').addClass(error ? 'alert-danger' : 'alert-success').text(message);
  }
  function errorMessage(err) {
    var details = [];
    Object.keys((err && err.errors) || {}).forEach(function (field) {
      var value = err.errors[field];
      details = details.concat(Array.isArray(value) ? value : [value]);
    });
    return ((err && err.message) || '操作失敗，請稍後再試') + (details.length ? '：' + details.join('；') : '');
  }
  function load(view) {
    if (view === 'dashboard') {
      return $.when(Service.getEmployees(), Service.getAttendances(), Service.getLeaves(), Service.getPayrolls(), Service.getTurnoverRisk())
        .then(function (employees, attendance, leaves, payrolls, risks) {
          return { employees: employees.data, attendance: attendance.data, leaves: leaves.data, payrolls: payrolls.data, risks: risks.data };
        });
    }
    if (view === 'employees') {
      return Service.getEmployees().then(function (employees) { return { employees: employees.data }; });
    }
    if (view === 'attendance') {
      return $.when(Service.getEmployees(), Service.getAttendances({ work_date: Views.today() }), Service.getLeaves({ approval_status: 'approved' }))
        .then(function (employees, attendance, leaves) { return { employees: employees.data, attendance: attendance.data, leaves: leaves.data }; });
    }
    if (view === 'leaves') {
      return $.when(Service.getEmployees(), Service.getLeaves({ approval_status: 'pending' }))
        .then(function (employees, leaves) { return { employees: employees.data, leaves: leaves.data }; });
    }
    return $.when(Service.getEmployees(), Service.getPayrolls({ pay_month: month }))
      .then(function (employees, payrolls) { return { employees: employees.data, payrolls: payrolls.data }; });
  }
  function render() {
    var view = window.location.hash.slice(1) || 'dashboard';
    if (['dashboard', 'employees', 'attendance', 'leaves', 'payrolls'].indexOf(view) === -1) { view = 'dashboard'; }
    currentView = view;
    currentData = null;
    var version = ++renderVersion;
    Views.destroyCharts();
    CyberHR.Layout.setActive(view);
    $('#hrContent').html('<p class="text-secondary">資料載入中…</p>');
    load(view).done(function (data) {
      if (version !== renderVersion) { return; }
      currentData = data;
      $('#hrContent').html(view === 'payrolls' ? Views.payrolls(data, month) : Views[view](data));
      if (view === 'dashboard') { Views.mountCharts(data); }
    }).fail(function (err) {
      if (version !== renderVersion) { return; }
      $('#hrContent').empty();
      notice(errorMessage(err), true);
    });
  }
  function resetFormErrors(form, alert) {
    $(alert).addClass('d-none').text('');
    $(form).find('.is-invalid').removeClass('is-invalid');
    $(form).find('[data-error-for]').text('');
  }
  function formError(form, alert, err) {
    $(alert).text(errorMessage(err)).removeClass('d-none');
    Object.keys((err && err.errors) || {}).forEach(function (field) {
      var messages = err.errors[field];
      $(form).find('[name]').filter(function () { return this.name === field; }).addClass('is-invalid');
      $(form).find('[data-error-for]').filter(function () { return $(this).attr('data-error-for') === field; })
        .text(Array.isArray(messages) ? messages.join('、') : messages);
    });
  }
  function run(promise, callback) {
    busy = true;
    promise.done(function (result) {
      notice(result.message, false);
      if (callback) { callback(result); }
      if (currentView === window.location.hash.slice(1) || (!window.location.hash && currentView === 'dashboard')) { render(); }
    }).fail(function (err) { notice(errorMessage(err), true); })
      .always(function () { busy = false; });
  }
  function showEmployee(id) {
    var employee = currentData && Views.employeeById(currentData.employees, id);
    if (!employee) { notice('找不到員工資料，請重新整理', true); return; }
    $('#employeeDetailsBody').html(Views.employeeDetails(employee));
    bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('employeeDetails')).show();
  }
  function editEmployee(employee) {
    employeeEditing = employee || null;
    var form = $('#employeeForm')[0];
    form.reset();
    resetFormErrors('#employeeForm', '#employeeError');
    $('#employeeModalLabel').text(employee ? '編輯員工資料' : '新增員工');
    $('#employeePasswordGroup').toggleClass('d-none', !!employee);
    form.elements.password.required = !employee;
    if (employee) {
      ['emp_code', 'name', 'department', 'role', 'email', 'join_date', 'base_salary', 'annual_leave_quota', 'status'].forEach(function (field) {
        form.elements[field].value = employee[field];
      });
    } else {
      form.elements.join_date.value = Views.today();
      form.elements.base_salary.value = 0;
      form.elements.annual_leave_quota.value = 0;
      form.elements.status.value = 'probation';
    }
    bootstrap.Modal.getOrCreateInstance(document.getElementById('employeeModal')).show();
  }

  $(window).on('hashchange', function () { $('#pageNotice').addClass('d-none'); render(); });
  $(document).on('input change', '#employeeSearch, #departmentFilter', function () {
    if (currentData) { $('#employeeTable').html(Views.employeeRows(currentData.employees, $('#employeeSearch').val(), $('#departmentFilter').val())); }
  });
  $(document).on('click', '#addEmployee', function () { editEmployee(null); });
  $(document).on('click', '.employee-details, .employee-row', function (event) {
    if ($(event.target).closest('button').length && !$(event.target).closest('.employee-details').length) { return; }
    event.stopPropagation();
    showEmployee($(this).attr('data-id'));
  });
  $(document).on('click', '.edit-employee', function () {
    var employee = currentData && Views.employeeById(currentData.employees, $(this).attr('data-id'));
    if (!employee) { notice('找不到員工資料，請重新整理', true); return; }
    editEmployee(employee);
  });
  $(document).on('click', '.deactivate-employee', function () {
    var employee = currentData && Views.employeeById(currentData.employees, $(this).attr('data-id'));
    if (busy || !employee) { return; }
    if (Number(employee.id) === Number(CyberHR.Auth.getSession().employee_id)) { notice('無法停用目前登入的帳號', true); return; }
    if (!window.confirm('確定將「' + employee.name + '」設為離職／停用？該帳號將無法登入，出勤、假單與薪資紀錄會保留。')) { return; }
    run(Service.updateEmployee(employee.id, { status: 'resigned' }));
  });
  $(document).on('submit', '#employeeForm', function (event) {
    event.preventDefault();
    if (busy) { return; }
    resetFormErrors('#employeeForm', '#employeeError');
    var form = this;
    var payload = {};
    ['emp_code', 'name', 'department', 'role', 'email', 'join_date', 'base_salary', 'annual_leave_quota', 'status'].forEach(function (field) { payload[field] = form.elements[field].value; });
    if (!employeeEditing) { payload.password = form.elements.password.value; }
    if (employeeEditing && payload.status === 'resigned' && employeeEditing.status !== 'resigned') {
      if (Number(employeeEditing.id) === Number(CyberHR.Auth.getSession().employee_id)) {
        $('#employeeError').text('無法停用目前登入的帳號').removeClass('d-none'); return;
      }
      if (!window.confirm('確定將此員工設為離職／停用？帳號將無法登入，關聯紀錄會保留。')) { return; }
    }
    busy = true;
    $('#employeeSubmit').prop('disabled', true);
    (employeeEditing ? Service.updateEmployee(employeeEditing.id, payload) : Service.createEmployee(payload))
      .done(function (res) {
        bootstrap.Modal.getOrCreateInstance(document.getElementById('employeeModal')).hide();
        notice(res.message, false);
        if (currentView === 'employees') { render(); }
      }).fail(function (err) { formError('#employeeForm', '#employeeError', err); })
      .always(function () { busy = false; $('#employeeSubmit').prop('disabled', false); });
  });
  $(document).on('change', '#abnormalOnly', function () {
    if (currentData) { $('#attendanceTable').html(Views.attendanceRows(currentData, this.checked)); }
  });
  $(document).on('click', '#exportAttendance', function () { notice('出勤 Excel 匯出尚未串接 Python 引擎，暫不提供下載。', true); });
  $(document).on('click', '.review-leave', function () {
    if (busy) { return; }
    run(Service.reviewLeave(Number($(this).attr('data-id')), $(this).attr('data-decision'), CyberHR.Auth.getSession().employee_id));
  });
  $(document).on('change', '#payMonth', function () {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(this.value)) { notice('請選擇有效的薪資月份', true); return; }
    month = this.value;
    $('#pageNotice').addClass('d-none');
    render();
  });
  $(document).on('click', '#syncPayroll', function () {
    if (busy) { return; }
    if (!window.confirm('同步將依核准事假、病假扣薪，並將符合條件的待發放獎金歸零且無法自動復原。是否繼續？')) { return; }
    run(Service.syncLeaveDeductions(month));
  });
  $(document).on('click', '#issuePayroll', function () {
    if (busy) { return; }
    var ids = $('.select-payroll:checked').map(function () { return Number(this.value); }).get();
    if (!ids.length) { notice('請至少勾選一筆待發放薪資單', true); return; }
    if (!window.confirm('確定發放勾選的 ' + ids.length + ' 筆薪資單？發放後無法編輯。')) { return; }
    run(Service.issuePayrolls(ids));
  });
  $(document).on('click', '.edit-payroll', function () {
    var id = Number($(this).attr('data-id'));
    var payroll = currentData && currentData.payrolls.filter(function (p) { return Number(p.id) === id && p.payment_status === 'pending'; })[0];
    if (!payroll) { notice('薪資單不存在或已發放，請重新整理', true); return; }
    payrollEditing = payroll;
    resetFormErrors('#payrollForm', '#payrollError');
    $('#payrollEditName').text(payroll.payroll_code);
    $('#overtimePay').val(payroll.overtime_pay);
    $('#payrollBonus').val(payroll.bonus);
    bootstrap.Modal.getOrCreateInstance(document.getElementById('payrollModal')).show();
  });
  $(document).on('submit', '#payrollForm', function (event) {
    event.preventDefault();
    if (busy || !payrollEditing) { return; }
    resetFormErrors('#payrollForm', '#payrollError');
    busy = true;
    $('#payrollSubmit').prop('disabled', true);
    Service.updatePayroll(payrollEditing.id, { overtime_pay: $('#overtimePay').val(), bonus: $('#payrollBonus').val() })
      .done(function (res) {
        bootstrap.Modal.getOrCreateInstance(document.getElementById('payrollModal')).hide();
        notice(res.message, false);
        if (currentView === 'payrolls') { render(); }
      }).fail(function (err) { formError('#payrollForm', '#payrollError', err); })
      .always(function () { busy = false; $('#payrollSubmit').prop('disabled', false); });
  });
  $(document).on('click', '.preview-payroll', function () {
    var id = Number($(this).attr('data-id'));
    var payroll = currentData && currentData.payrolls.filter(function (p) { return Number(p.id) === id; })[0];
    var employee = payroll && Views.employeeById(currentData.employees, payroll.employee_id);
    if (!payroll || !employee) { notice('找不到薪資單或所屬員工', true); return; }
    $('#payslipContent').html(CyberHR.Payslip.render(payroll, employee));
    bootstrap.Modal.getOrCreateInstance(document.getElementById('payslipModal')).show();
  });
  $(document).on('click', '#printPayslip', function () { window.print(); });
  $(document).on('hidden.bs.modal', '#payslipModal', function () { $('#payslipContent').empty(); });
  $(function () {
    if (!CyberHR.Auth.checkAuth('hr')) { return; }
    CyberHR.Layout.init();
    render();
  });
})(jQuery);
