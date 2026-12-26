// Keystone's page answers for any address it does not have. One of the interns' apps' goes to their own page.
if (location.pathname === '/interns/index.html') location.replace('/');
else if (location.pathname.startsWith('/interns/')) location.replace(`/interns/index.html?at=${encodeURIComponent(location.pathname.slice('/interns'.length) + location.search)}`);

// Before the first paint: the light theme for whoever chose it, so Keystone does not open black and then turn white.
// Everything else about the look waits for Keystone's own code (packages/ui/src/look.ts), which keeps it under this name.
try {
  const { theme, motion } = JSON.parse(localStorage.getItem('keystone.look')) ?? {};

  if (theme === 'light' || (theme === 'device' && matchMedia('(prefers-color-scheme: light)').matches)) document.documentElement.dataset.theme = 'light';

  // Less motion holds for the screen shown while Keystone opens, too.
  if (motion === 'less') document.documentElement.dataset.motion = 'less';
} catch { /* nothing kept, or storage refused: dark, as it is first seen */ }
