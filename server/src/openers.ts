import { spawn, execFile } from 'node:child_process';

function fireAndForget(command: string, args: string[], options: { cwd?: string } = {}) {
  const child = spawn(command, args, { ...options, detached: true, stdio: 'ignore', windowsHide: false, shell: false });
  child.on('error', () => {
    // 열기 실패는 사용자에게 API 오류로 전달하기 어려우므로 무시 (탐색기 등은 종료 코드가 불규칙)
  });
  child.unref();
}

/** 등록된 프로젝트 경로에 대해서만 호출된다. 임의 명령 실행 경로가 아니다. */
export function openFolder(dir: string) {
  fireAndForget('explorer', [dir]);
}

export function openEditor(dir: string, editorCommand = 'code') {
  // code는 .cmd 셸 스크립트이므로 cmd를 통해 실행한다.
  fireAndForget('cmd', ['/c', editorCommand, dir]);
}

export function openTerminal(dir: string) {
  // Windows Terminal이 있으면 사용, 없으면 cmd 새 창
  const child = spawn('wt', ['-d', dir], { detached: true, stdio: 'ignore', shell: false });
  child.on('error', () => {
    fireAndForget('cmd', ['/c', 'start', 'cmd', '/K', `cd /d ${dir}`]);
  });
  child.unref();
}

// Windows 네이티브 폴더 선택 대화상자. TopMost 폼을 소유자로 넘겨 다른 창에 가려지지 않게 한다.
const PICK_FOLDER_SCRIPT = `
Add-Type -AssemblyName System.Windows.Forms
$dlg = New-Object System.Windows.Forms.FolderBrowserDialog
$dlg.Description = '등록할 프로젝트 폴더를 선택하세요'
$dlg.ShowNewFolderButton = $true
$owner = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true }
if ($dlg.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) {
  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
  [Console]::Out.Write($dlg.SelectedPath)
}
`;

let pickerOpen = false;

export function isPickerOpen() {
  return pickerOpen;
}

export function pickFolder(): Promise<string | undefined> {
  return new Promise((resolve, reject) => {
    pickerOpen = true;
    const encoded = Buffer.from(PICK_FOLDER_SCRIPT, 'utf16le').toString('base64');
    execFile(
      'powershell',
      ['-NoProfile', '-STA', '-EncodedCommand', encoded],
      { windowsHide: true, timeout: 5 * 60 * 1000, encoding: 'utf8' },
      (err, stdout) => {
        pickerOpen = false;
        if (err) return reject(new Error('폴더 선택 대화상자를 열지 못했습니다.'));
        const selected = stdout.trim();
        resolve(selected || undefined);
      },
    );
  });
}

export function openBrowser(url: string) {
  if (!/^https?:\/\//.test(url)) return;
  fireAndForget('cmd', ['/c', 'start', '', url]);
}
