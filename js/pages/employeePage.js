(function ($) {
  'use strict';

  var CyberHR = window.CyberHR;
  var Service = CyberHR.Service;
  var Views = CyberHR.EmployeeViews;
  var employeeId;
  var currentView;
  var renderVersion = 0;
  var clockPending = false;
  var leavePending = false;

  function notice(message, isError) {
    $('#pageNotice').removeClass('d-none alert-danger alert-success').addClass(isError ? 'alert-danger' : 'alert-success').text(message);
  }

  function render() {
    var view = window.location.hash.slice(1) || 'dashboard';
    if (['dashboard', 'attendance', 'leaves', 'payrolls'].indexOf(view) < 0) { view = 'dashboard'; }
    currentView = view;
    var version = ++renderVersion;
    CyberHR.Layout.setActive(view);
    $('#employeeContent').html('<p class="text-secondary">資料載入中…</p>');
    Views[view](employeeId).done(function (html) {
      if (version === renderVersion) { $('#employeeContent').html(html); }
    }).fail(function (err) {
      if (version === renderVersion) {
        $('#employeeContent').empty();
        notice((err && err.message) || '資料載入失敗，請稍後再試', true);
      }
    });
  }

  function resetLeaveErrors() {
    $('#leaveError').addClass('d-none').text('');
    $('#leaveForm .is-invalid').removeClass('is-invalid');
    $('#leaveForm [data-error-for]').text('');
  }

  $(window).on('hashchange', function () {
    $('#pageNotice').addClass('d-none');
    render();
  });

  $(document).on('click', '#clockIn, #clockOut', function () {
    if (clockPending) { return; }
    var isClockIn = this.id === 'clockIn';
    clockPending = true;
    $('#clockIn, #clockOut').prop('disabled', true);
    (isClockIn ? Service.clockIn(employeeId, $('#clockLocation').val()) : Service.clockOut(employeeId))
      .done(function (res) { notice(res.message, false); })
      .fail(function (err) { notice(err.message, true); })
      .always(function () {
        clockPending = false;
        if (currentView === 'attendance') { render(); }
      });
  });

  $(document).on('show.bs.modal', '#leaveModal', function () {
    $('#leaveForm')[0].reset();
    resetLeaveErrors();
  });

  $(document).on('submit', '#leaveForm', function (event) {
    event.preventDefault();
    if (leavePending) { return; }
    resetLeaveErrors();
    var form = this;
    var payload = {
      employee_id: employeeId,
      leave_type: form.elements.leave_type.value,
      start_date: form.elements.start_date.value,
      end_date: form.elements.end_date.value,
      days: form.elements.days.value,
      reason: form.elements.reason.value
    };
    leavePending = true;
    $('#leaveSubmit').prop('disabled', true);
    Service.createLeave(payload).done(function (res) {
      bootstrap.Modal.getOrCreateInstance(document.getElementById('leaveModal')).hide();
      notice(res.message, false);
      if (currentView === 'leaves') { render(); }
    }).fail(function (err) {
      $('#leaveError').text(err.message || '假單送出失敗').removeClass('d-none');
      Object.keys(err.errors || {}).forEach(function (field) {
        $('#leaveForm [name]').filter(function () { return this.name === field; }).addClass('is-invalid');
        $('#leaveForm [data-error-for]').filter(function () { return $(this).attr('data-error-for') === field; }).text(err.errors[field].join('、'));
      });
    }).always(function () {
      leavePending = false;
      $('#leaveSubmit').prop('disabled', false);
    });
  });

  $(document).on('click', '.preview-payslip', function () {
    var id = Number($(this).attr('data-id'));
    var button = $(this).prop('disabled', true);
    $.when(Service.getPayrolls({ employee_id: employeeId }), Service.getEmployee(employeeId))
      .done(function (payrollRes, employeeRes) {
        var payroll = payrollRes.data.filter(function (row) {
          return Number(row.id) === id && Number(row.employee_id) === Number(employeeId);
        })[0];
        if (!payroll || Number(employeeRes.data.id) !== Number(employeeId)) {
          notice('找不到本人薪資單', true);
          return;
        }
        $('#payslipContent').html(Views.payslip(payroll, employeeRes.data));
        bootstrap.Modal.getOrCreateInstance(document.getElementById('payslipModal')).show();
      }).fail(function (err) { notice(err.message || '薪資單載入失敗', true); })
      .always(function () { button.prop('disabled', false); });
  });

  $(document).on('click', '#printPayslip', function () { window.print(); });
  $(document).on('hidden.bs.modal', '#payslipModal', function () { $('#payslipContent').empty(); });

  $(function () {
    if (!CyberHR.Auth.checkAuth('employee')) { return; }
    employeeId = CyberHR.Auth.getSession().employee_id;
    CyberHR.Layout.init();
    render();
  });
})(jQuery);
