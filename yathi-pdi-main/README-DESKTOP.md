# Yathi Pumps PDI Desktop Application

## Installation

1. On a 64-bit Windows 10 or Windows 11 computer, run `YathiPDI-Setup.exe`.
2. Select the installation directory if prompted.
3. Keep the Desktop and Start Menu shortcuts enabled.
4. Open **Yathi Pumps PDI** from the shortcut.

Python and Node.js are not required on the target computer.

## First Launch

1. The desktop application creates `%LOCALAPPDATA%\YathiPDI\data`.
2. It initializes `pdi_system.db`.
3. It creates a desktop session secret outside the installation directory.
4. The first administrator account is created through the application setup screen.
5. Gemini is optional until a valid key is configured.

## Persistent Data

Business data is stored under:

```text
%LOCALAPPDATA%\YathiPDI\data
```

The data directory contains:

- `pdi_system.db`
- `uploads`
- `generated_reports`
- `user_templates`
- `backups`
- `logs`
- `desktop.env`

Uninstalling the application does not remove this directory.

## Gemini Configuration

Open **PDI data folder** from the startup error screen or navigate to:

```text
%LOCALAPPDATA%\YathiPDI\data
```

Edit `desktop.env` and set:

```text
GEMINI_API_KEY=your_company_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

Restart the application. Do not place the key in source files or Electron JavaScript.

## LibreOffice PDF Generation

Havells PDF conversion uses LibreOffice in the existing backend. Install LibreOffice 64-bit and ensure `soffice.com` is available in the normal Program Files location or set:

```text
PDI_HAVELLS_SOFFICE=C:\Program Files\LibreOffice\program\soffice.com
```

The setting can be added to `desktop.env`.

## Building

Prerequisites:

- Python 3.12
- Node.js 22
- npm
- Windows 10/11 x64
- LibreOffice when running PDF tests

Run from the repository root:

```powershell
.\scripts\build-installer.ps1
```

The final installer is written to:

```text
dist\YathiPDI-Setup.exe
```

Individual build stages:

```powershell
.\scripts\setup-desktop.ps1
.\scripts\build-frontend.ps1
.\scripts\build-backend.ps1
.\scripts\clean-build.ps1
```
