@echo off
setlocal
rem Venator : installe Firefox dans .\firefox si aucun Firefox/LibreWolf n'est present
set "DIR=%~dp0"
set "DIR=%DIR:~0,-1%"
set "FF=%DIR%\firefox"

for %%P in (
  "%FF%\firefox.exe"
  "%ProgramFiles%\LibreWolf\librewolf.exe"
  "%ProgramFiles%\Mozilla Firefox\firefox.exe"
  "%ProgramFiles(x86)%\Mozilla Firefox\firefox.exe"
  "%LocalAppData%\Mozilla Firefox\firefox.exe"
) do if exist %%P (echo Navigateur deja present : %%~P & goto cfg)

echo Telechargement de Firefox...
set "SETUP=%TEMP%\firefox-setup.exe"
curl -fL -o "%SETUP%" "https://download.mozilla.org/?product=firefox-latest-ssl&os=win64&lang=fr" || (echo Echec du telechargement. & pause & exit /b 1)
echo Installation dans %FF% ...
"%SETUP%" /S /InstallDirectoryPath="%FF%" /DesktopShortcut=false /StartMenuShortcut=false /MaintenanceService=false
del "%SETUP%"
if not exist "%FF%\firefox.exe" (echo Echec de l'installation. & pause & exit /b 1)

:cfg
rem config Venator (page d'accueil + extension Musique) dans le Firefox local
if exist "%FF%\firefox.exe" (
  copy /y "%DIR%\newtab\autoconfig.js" "%FF%\defaults\pref\autoconfig.js" >nul
  copy /y "%DIR%\newtab\venator.cfg" "%FF%\venator.cfg" >nul
)
echo OK. Lancez venator.bat
pause
