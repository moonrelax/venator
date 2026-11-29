@echo off
rem Venator 5 - lanceur Windows
rem   venator.bat                          mode normal
rem   venator.bat --proxy                  mode proxy (proxy gratuit ProxyScrape, teste automatiquement)
rem   venator.bat --tor                    mode proxy via Tor
setlocal enabledelayedexpansion
set "DIR=%~dp0"
set "DIR=%DIR:~0,-1%"
set "PTYPE=" & set "PHOST=" & set "PPORT="

if /i "%~1"=="--tor"   (set "PTYPE=tor" & goto proxy)
if /i "%~1"=="--proxy" (
  echo Recuperation et test des proxys ProxyScrape...
  for /f "tokens=1,2 delims=:" %%a in ('powershell -NoProfile -ExecutionPolicy Bypass -File "%DIR%\pick-proxy.ps1"') do (set "PTYPE=socks5" & set "PHOST=%%a" & set "PPORT=%%b")
  if not defined PHOST (echo Aucun proxy fonctionnel trouve, reessayez. & pause & exit /b 1)
  goto proxy
)

set "PROFILE=%DIR%\profile"
if not exist "%PROFILE%" xcopy /e /i /q "%DIR%\template" "%PROFILE%" >nul
copy /y "%DIR%\template\user.js" "%PROFILE%\user.js" >nul
xcopy /e /i /q /y "%DIR%\template\chrome" "%PROFILE%\chrome" >nul
for /f "delims=" %%u in ('powershell -NoProfile -Command "([uri]'%DIR%\start\index.html').AbsoluteUri"') do set "HOME_URL=%%u"
>>"%PROFILE%\user.js" echo user_pref("browser.startup.homepage", "%HOME_URL%");
goto launch

:proxy
if /i "%PTYPE%"=="tor" (
  set "PTYPE=socks5" & set "PHOST=127.0.0.1"
  for %%p in (9150 9050) do if not defined PPORT (netstat -an | findstr /r /c:"127.0.0.1:%%p .*LISTENING" >nul && set "PPORT=%%p")
  if not defined PPORT (
    if not exist "%DIR%\tor\tor.exe" (
      echo Tor introuvable. Ouvrez Tor Browser, ou placez le "Tor Expert Bundle"
      echo ^(https://www.torproject.org/download/tor/^) dans "%DIR%\tor\".
      pause & exit /b 1
    )
    if not exist "%DIR%\tor-data" mkdir "%DIR%\tor-data"
    type nul > "%DIR%\tor-data\tor.log"
    start "" /b "%DIR%\tor\tor.exe" --SocksPort 9050 --DataDirectory "%DIR%\tor-data" --Log "notice file %DIR%\tor-data\tor.log"
    echo Connexion au reseau Tor...
    for /l %%i in (1,1,60) do if not defined PPORT (
      timeout /t 1 >nul
      findstr /c:"Bootstrapped 100%%" "%DIR%\tor-data\tor.log" >nul 2>&1 && set "PPORT=9050"
    )
    if not defined PPORT (echo Echec de connexion a Tor. & pause & exit /b 1)
  )
)
powershell -NoProfile -Command "try{(New-Object Net.Sockets.TcpClient('%PHOST%',%PPORT%)).Close()}catch{exit 1}" || (echo Proxy %PHOST%:%PPORT% injoignable - lancement annule. & pause & exit /b 1)

set "PROFILE=%DIR%\profile-proxy"
if not exist "%PROFILE%" (
  mkdir "%PROFILE%\extensions"
  copy /y "%DIR%\template\extensions\uBlock0@raymondhill.net.xpi" "%PROFILE%\extensions\" >nul
)
if not exist "%PROFILE%\places.sqlite" copy /y "%DIR%\template\places.sqlite" "%PROFILE%\" >nul & copy /y "%DIR%\template\favicons.sqlite" "%PROFILE%\" >nul
xcopy /e /i /q /y "%DIR%\template\chrome" "%PROFILE%\chrome" >nul
>>"%PROFILE%\chrome\userChrome.css" echo #navigator-toolbox{border-top:3px solid #a46cff !important}
copy /y /b "%DIR%\template\user.js"+"%DIR%\anon.js" "%PROFILE%\user.js" >nul
for /f "delims=" %%u in ('powershell -NoProfile -Command "([uri]'%DIR%\start\index.html').AbsoluteUri"') do >>"%PROFILE%\user.js" echo user_pref("browser.startup.homepage", "%%u"^);
>>"%PROFILE%\user.js" echo user_pref("network.proxy.type", 1);
if /i "%PTYPE%"=="http" (
  >>"%PROFILE%\user.js" echo user_pref("network.proxy.http", "%PHOST%"^); user_pref("network.proxy.http_port", %PPORT%^);
  >>"%PROFILE%\user.js" echo user_pref("network.proxy.ssl", "%PHOST%"^); user_pref("network.proxy.ssl_port", %PPORT%^);
) else (
  >>"%PROFILE%\user.js" echo user_pref("network.proxy.socks", "%PHOST%"^); user_pref("network.proxy.socks_port", %PPORT%^);
  >>"%PROFILE%\user.js" echo user_pref("network.proxy.socks_version", %PTYPE:socks=%^);
)

:launch
set "B="
for %%P in (
  "%DIR%\..\Venator 4.0\Venator\venator.exe"
  "%DIR%\browser\venator.exe"
  "%DIR%\firefox\firefox.exe"
  "%ProgramFiles%\LibreWolf\librewolf.exe"
  "%ProgramFiles%\Mozilla Firefox\firefox.exe"
  "%ProgramFiles(x86)%\Mozilla Firefox\firefox.exe"
  "%LocalAppData%\Mozilla Firefox\firefox.exe"
) do if not defined B if exist %%P set "B=%%~P"
if not defined B (echo Firefox introuvable : lancez install.bat & pause & exit /b 1)
start "" "%B%" -no-remote -profile "%PROFILE%"
