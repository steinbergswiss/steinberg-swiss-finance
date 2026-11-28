def patch(path, repls):
    s = open(path, encoding='utf-8').read()
    for old, new in repls:
        assert old in s, (path, old[:90])
        s = s.replace(old, new, 1)
    open(path, 'w', encoding='utf-8', newline='\n').write(s)
    print('patched', path)

# ---- 1) Official support email everywhere ----
patch('src/components/layout.jsx', [
    ("              <li>support@steinberg.example</li>", "              <li>support@steinbergswiss.com</li>"),
])
patch('src/pages/public/Contact.jsx', [
    ("support@steinberg.example · info@steinberg.example", "support@steinbergswiss.com · info@steinbergswiss.com"),
])
patch('src/pages/public/Home.jsx', [
    ("support@steinberg.example · info@steinberg.example", "support@steinbergswiss.com · info@steinbergswiss.com"),
])

# ---- 2) Admin account email becomes support@steinbergswiss.com ----
s = open('src/data/seed.js', encoding='utf-8').read()
assert s.count("email: 'admin@steinberg.example',") == 1
s = s.replace("email: 'admin@steinberg.example',", "email: 'support@steinbergswiss.com',", 1)
open('src/data/seed.js', 'w', encoding='utf-8', newline='\n').write(s)
print('seed admin email updated')

# ---- 3) Upgrade existing stored states: migrate admin email ----
patch('src/lib/store.jsx', [
    ("    countryIso: u.countryIso || 'CH',\n  })).map((u) => {",
     "    countryIso: u.countryIso || 'CH',\n    email: u.id === 1 || u.email === 'admin@steinberg.example' ? 'support@steinbergswiss.com' : u.email,\n  })).map((u) => {"),
])

# ---- 4) Admin reset password function ----
patch('src/lib/banking.js', [
    ("export function adminUpdateUser(state, id, form) {",
     '''export function adminResetPassword(state, userId, newPassword) {
  const next = clone(state);
  const user = next.users.find((u) => u.id === Number(userId));
  if (!user) return { ok: false, errors: ['User not found.'], state };
  const pwd = String(newPassword || '').trim();
  if (pwd.length < 6) return { ok: false, errors: ['The password must be at least 6 characters.'], state };
  user.password = pwd;
  user.updatedAt = nowIso();
  return { ok: true, state: next, message: `Password reset for ${user.name}. New password: ${pwd}` };
}

export function adminUpdateUser(state, id, form) {'''),
])

# ---- 5) AdminUsers: per-row Reset password button ----
patch('src/pages/admin/AdminUsers.jsx', [
    ("import { adminCreateUser, adminDeleteUser, adminUpdateUser } from '../../lib/banking.js';",
     "import { adminCreateUser, adminDeleteUser, adminResetPassword, adminUpdateUser } from '../../lib/banking.js';"),
    ('''  const remove = (u) => {
    if (!window.confirm(`Delete user ${u.name}? Their ledger rows are removed too.`)) return;
    apply(adminDeleteUser(state, u.id));
  };''',
     '''  const remove = (u) => {
    if (!window.confirm(`Delete user ${u.name}? Their ledger rows are removed too.`)) return;
    apply(adminDeleteUser(state, u.id));
  };

  const resetPassword = (u) => {
    if (!window.confirm(`Reset the password for ${u.name}? A new password will be shown once.`)) return;
    const newPassword = Math.random().toString(36).slice(2, 10);
    apply(adminResetPassword(state, u.id, newPassword));
  };'''),
    ("              <td>\n                <div className=\"actions\">\n                  <button className=\"btn btn-ghost btn-sm\" onClick={() => open(u)}>Edit</button>",
     "              <td>\n                <div className=\"actions\">\n                  <button className=\"btn btn-ghost btn-sm\" onClick={() => open(u)}>Edit</button>\n                  <button className=\"btn btn-ghost btn-sm\" onClick={() => resetPassword(u)}>Reset password</button>"),
])

# ---- 6) Tawk.to chat widget in index.html ----
patch('index.html', [
    ('    <script type="module" src="/src/main.jsx"></script>',
     '''    <!--Start of Tawk.to Script-->
    <script type="text/javascript">
      var Tawk_API = Tawk_API || {}, Tawk_LoadStart = new Date();
      (function () {
        var s1 = document.createElement("script"), s0 = document.getElementsByTagName("script")[0];
        s1.async = true;
        s1.src = 'https://embed.tawk.to/6b0b5b0ef586bb3cfe74823e/1k8i5ncp8';
        s1.charset = 'UTF-8';
        s1.setAttribute('crossorigin', '*');
        s0.parentNode.insertBefore(s1, s0);
      })();
    </script>
    <!--End of Tawk.to Script-->
    <script type="module" src="/src/main.jsx"></script>'''),
])

print('TAWK + EMAIL + RESET OK')
