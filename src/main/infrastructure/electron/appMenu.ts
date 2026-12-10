import { app, Menu, type MenuItemConstructorOptions } from 'electron';

export const MENU_ACTIONS = ['settings', 'feedback:bug', 'feedback:idea'] as const;
export type MenuAction = (typeof MENU_ACTIONS)[number];

const separator: MenuItemConstructorOptions = { type: 'separator' };

function developerMenu(): MenuItemConstructorOptions[] {
  if (app.isPackaged) return [];
  return [
    {
      label: 'Entwicklung',
      submenu: [
        { role: 'reload', label: 'Neu laden' },
        { role: 'toggleDevTools', label: 'Entwicklerwerkzeuge' },
      ],
    },
  ];
}

export function installAppMenu(send: (action: MenuAction) => void): void {
  const template: MenuItemConstructorOptions[] = [
    {
      label: 'Ibis Tutor',
      submenu: [
        { role: 'about', label: 'Über Ibis Tutor' },
        separator,
        { label: 'Einstellungen …', accelerator: 'CmdOrCtrl+,', click: () => send('settings') },
        separator,
        { role: 'services', label: 'Dienste' },
        separator,
        { role: 'hide', label: 'Ibis Tutor ausblenden' },
        { role: 'hideOthers', label: 'Andere ausblenden' },
        { role: 'unhide', label: 'Alle einblenden' },
        separator,
        { role: 'quit', label: 'Ibis Tutor beenden' },
      ],
    },
    {
      label: 'Bearbeiten',
      submenu: [
        { role: 'undo', label: 'Widerrufen' },
        { role: 'redo', label: 'Wiederholen' },
        separator,
        { role: 'cut', label: 'Ausschneiden' },
        { role: 'copy', label: 'Kopieren' },
        { role: 'paste', label: 'Einsetzen' },
        { role: 'selectAll', label: 'Alles auswählen' },
      ],
    },
    {
      label: 'Darstellung',
      submenu: [
        { role: 'resetZoom', label: 'Originalgrösse' },
        { role: 'zoomIn', label: 'Vergrössern' },
        { role: 'zoomOut', label: 'Verkleinern' },
        separator,
        { role: 'togglefullscreen', label: 'Vollbild' },
      ],
    },
    ...developerMenu(),
    {
      label: 'Fenster',
      role: 'window',
      submenu: [
        { role: 'minimize', label: 'Im Dock ablegen' },
        { role: 'zoom', label: 'Zoomen' },
        separator,
        { role: 'close', label: 'Fenster schliessen' },
        { role: 'front', label: 'Alle nach vorne bringen' },
      ],
    },
    {
      label: 'Hilfe',
      role: 'help',
      submenu: [
        { label: 'Fehler melden …', click: () => send('feedback:bug') },
        { label: 'Feedback geben …', click: () => send('feedback:idea') },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
