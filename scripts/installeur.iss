; Fabrique dist\TimeNote-<version>-installation.exe avec Inno Setup 6. Usage : npm run installeur (après npm run build)
#ifndef Version
  #error Lancer par « npm run installeur » : la version vient de package.json.
#endif

[Setup]
AppId={{7C0B6B0E-3B1C-4E0B-9C53-6D1F0E2A9A41}
AppName=TimeNote
AppVersion={#Version}
AppPublisher=TimeNote
AppPublisherURL=https://github.com/NadianVEN/TimeNote
VersionInfoVersion={#Version}
; Même rangement que le zip : Application et Données côte à côte. Sans droits d'administrateur.
DefaultDirName={%USERPROFILE}\TimeNote
PrivilegesRequired=lowest
DirExistsWarning=no
DisableDirPage=no
DisableProgramGroupPage=yes
UninstallFilesDir={app}\Application
UninstallDisplayIcon={app}\Application\TimeNote.exe
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
; TimeNote reste près de l'horloge quand on ferme sa fenêtre : il faut le quitter pour le mettre à jour.
CloseApplications=force
RestartApplications=no
SetupIconFile=..\assets\icon.ico
WizardStyle=modern
Compression=lzma2/max
SolidCompression=yes
OutputDir=..\dist
OutputBaseFilename=TimeNote-{#Version}-installation

[Languages]
Name: "fr"; MessagesFile: "compiler:Languages\French.isl"

[Tasks]
Name: "bureau"; Description: "Mettre un raccourci sur le Bureau"

[Files]
Source: "..\dist\TimeNote-win32-x64\*"; DestDir: "{app}\Application"; Flags: ignoreversion recursesubdirs

[Icons]
Name: "{userprograms}\TimeNote"; Filename: "{app}\Application\TimeNote.exe"
Name: "{userdesktop}\TimeNote"; Filename: "{app}\Application\TimeNote.exe"; Tasks: bureau

[Run]
Filename: "{app}\Application\TimeNote.exe"; Description: "Ouvrir TimeNote"; Flags: nowait postinstall skipifsilent

[Code]
const RunKey = 'Software\Microsoft\Windows\CurrentVersion\Run';

procedure CurUninstallStepChanged(Step: TUninstallStep);
var Dir, Quoted, Value: String; Code: Integer;
begin
  Dir := ExpandConstant('{app}\Application\');
  if Step = usUninstall then begin
    // Quitte seulement le TimeNote de ce dossier.
    Quoted := Dir; StringChangeEx(Quoted, '''', '''''', True);
    Exec('powershell.exe', '-NoProfile -Command "Get-Process TimeNote -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith(''' + Quoted + ''', ''OrdinalIgnoreCase'') } | Stop-Process -Force; Start-Sleep 1"', '', SW_HIDE, ewWaitUntilTerminated, Code);
    if RegQueryStringValue(HKCU, RunKey, 'electron.app.TimeNote', Value) and (Pos(Lowercase(Dir), Lowercase(Value)) > 0) then
      RegDeleteValue(HKCU, RunKey, 'electron.app.TimeNote');
  end;
  if (Step = usPostUninstall) and not UninstallSilent and DirExists(ExpandConstant('{app}\Données')) then
    MsgBox('Vos rendez-vous sont gardés dans ' + ExpandConstant('{app}\Données') + '.' + #13#10 + 'Supprimez ce dossier si vous n''en avez plus besoin.', mbInformation, MB_OK);
end;
