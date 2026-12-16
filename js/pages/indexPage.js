(function ($) {
  'use strict';

  var Auth = window.CyberHR.Auth;
  var Service = window.CyberHR.Service;
  var TEST_PASSWORD = '123456';

  function showError(message) {
    // 使用 .text() 輸出，避免 XSS
    $('#loginError').text(message).removeClass('d-none');
  }

  function resetErrors() {
    $('#loginError').addClass('d-none').text('');
    $('#loginForm .form-control').removeClass('is-invalid');
    $('#loginForm [data-error-for]').text('');
  }

  function showFieldErrors(errors) {
    Object.keys(errors || {}).forEach(function (field) {
      $('#loginForm [name="' + field + '"]').addClass('is-invalid');
      $('#loginForm [data-error-for="' + field + '"]').text(errors[field][0]);
    });
  }

  function setLoading(loading) {
    $('#loginSubmit').prop('disabled', loading)
      .find('.spinner-border').toggleClass('d-none', !loading);
  }

  function initSessionState() {
    if (Auth.isLoggedIn()) {
      $('#loginTriggerText').text('進入系統');
      $('#loginTrigger').removeAttr('data-bs-toggle data-bs-target');
    }
  }

  $(document).on('click', '#loginTrigger', function () {
    if (Auth.isLoggedIn()) {
      window.location.href = Auth.getHomePage(Auth.getSession().system_role);
    }
  });

  $(document).on('click', '.quick-login', function () {
    resetErrors();
    $('#empCode').val($(this).data('emp-code'));
    $('#password').val(TEST_PASSWORD);
    $('#loginSubmit').trigger('focus');
  });

  $(document).on('submit', '#loginForm', function (e) {
    e.preventDefault();
    resetErrors();
    setLoading(true);

    Auth.login($('#empCode').val(), $('#password').val())
      .done(function (res) {
        window.location.href = res.data.redirect_url;
      })
      .fail(function (err) {
        showError(err.message);
        showFieldErrors(err.errors);
        setLoading(false);
      });
  });

  $(document).on('shown.bs.modal', '#loginModal', function () {
    $('#empCode').trigger('focus');
  });

  $(document).on('hidden.bs.modal', '#loginModal', function () {
    resetErrors();
    $('#loginForm')[0].reset();
    setLoading(false);
  });

  $(function () {
    initSessionState();
    Service.init(); // 預先載入初始資料，縮短首次登入等待時間
  });
})(jQuery);
