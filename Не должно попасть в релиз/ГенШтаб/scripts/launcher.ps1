[CmdletBinding()]
param(
  [Parameter(ValueFromRemainingArguments = $true)]
  [string[]]$AppArgs
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

function Write-Info {
  param([string]$Message)
  Write-Host ("[ГенШтаб] " + $Message)
}

function Resolve-FullPath {
  param([string]$Value)
  if ([string]::IsNullOrWhiteSpace($Value)) { return $null }
  try {
    $resolved = Resolve-Path -LiteralPath $Value -ErrorAction Stop
    return $resolved.ProviderPath
  } catch {
    return $null
  }
}

function Get-Prop {
  param($Object, [string]$Name)
  if ($null -eq $Object) { return $null }
  $property = $Object.PSObject.Properties[$Name]
  if ($null -eq $property) { return $null }
  return $property.Value
}

function Test-Workspace {
  param([string]$Directory)
  if ([string]::IsNullOrWhiteSpace($Directory)) { return $false }
  try {
    $modDir = Join-Path $Directory 'Мы не отсюда\wnfh'
    $projectFile = Join-Path $Directory 'Не должно попасть в релиз\СхемМастер\wnfh_scheme.project.json'
    return (Test-Path -LiteralPath $modDir -PathType Container) -and (Test-Path -LiteralPath $projectFile -PathType Leaf)
  } catch {
    return $false
  }
}

function Find-WorkspaceUp {
  param([string]$Start)
  $current = Resolve-FullPath $Start
  if (-not $current) { return $null }
  for ($depth = 0; $depth -lt 20; $depth++) {
    if (Test-Workspace $current) { return $current }
    $parent = [IO.Path]::GetDirectoryName($current)
    if ([string]::IsNullOrEmpty($parent) -or $parent -eq $current) { break }
    $current = $parent
  }
  return $null
}

function Get-RuntimeStamp {
  param([string]$Id)
  if ($Id -match '(\d{8})-(\d{6})') {
    try {
      return [DateTime]::ParseExact(
        ($Matches[1] + $Matches[2]),
        'yyyyMMddHHmmss',
        [Globalization.CultureInfo]::InvariantCulture,
        [Globalization.DateTimeStyles]::AssumeUniversal
      )
    } catch {
      return [DateTime]::MinValue
    }
  }
  return [DateTime]::MinValue
}

function Quote-Arg {
  param([string]$Value)
  if ($Value -notmatch '[\s"]') { return $Value }
  $escaped = $Value -replace '(\\*)"', '$1$1\"'
  $escaped = $escaped -replace '(\\+)$', '$1$1'
  return '"' + $escaped + '"'
}

function Find-TarExecutable {
  $systemTar = Join-Path $env:SystemRoot 'System32\tar.exe'
  if (Test-Path -LiteralPath $systemTar -PathType Leaf) { return $systemTar }
  $command = Get-Command tar.exe -ErrorAction SilentlyContinue
  if ($command) { return $command.Source }
  return $null
}

function Extract-SevenZip {
  param(
    [string]$Archive,
    [string]$Destination,
    [string]$ExpectedFile,
    [string]$Description,
    [string]$SevenZip
  )
  if (Test-Path -LiteralPath $Destination) {
    Remove-Item -LiteralPath $Destination -Recurse -Force
  }
  New-Item -ItemType Directory -Path $Destination -Force | Out-Null
  # Собственный 7za.exe поддерживает LZMA2 независимо от версии системного
  # tar.exe; tar оставлен только как аварийный запасной вариант.
  $useBundledSevenZip = [bool]($SevenZip -and (Test-Path -LiteralPath $SevenZip -PathType Leaf))
  if ($env:GEN_SHTAB_DEBUG) {
    if ($useBundledSevenZip) {
      Write-Info ("Распаковываю " + $Description + " через встроенный 7za.exe.")
    } else {
      Write-Info ("Распаковываю " + $Description + " через системный tar.exe.")
    }
  }
  if ($useBundledSevenZip) {
    & $SevenZip x -y ("-o" + $Destination) $Archive -bso0 -bsp0
    if ($LASTEXITCODE -ne 0) {
      throw "Не удалось распаковать $Description (7za.exe вернул код $LASTEXITCODE)."
    }
  } else {
    $tar = Find-TarExecutable
    if (-not $tar) {
      throw "Не найден встроенный 7za.exe (prebuilt\tools\7za.exe), а системный tar.exe отсутствует. Нечем распаковать $Description."
    }
    & $tar -xf $Archive -C $Destination
    if ($LASTEXITCODE -ne 0) {
      throw "Не удалось распаковать $Description (tar.exe вернул код $LASTEXITCODE)."
    }
  }
  if (-not (Test-Path -LiteralPath (Join-Path $Destination $ExpectedFile) -PathType Leaf)) {
    throw "В архиве $Description нет файла $ExpectedFile."
  }
}

try {
  $launcherRoot = Resolve-FullPath (Split-Path -Parent $PSScriptRoot)
  if (-not $launcherRoot) { throw "Не удалось определить папку ГенШтаба." }
  Set-Location -LiteralPath $launcherRoot
  $dataRoot = $env:GEN_SHTAB_DATA_DIR
  if ([string]::IsNullOrWhiteSpace($dataRoot)) {
    $dataRoot = Join-Path $env:LOCALAPPDATA 'GenShtab'
  }
  # Если батник запущен из окружения DSH/Electron, эта переменная заставит
  # GenShtab.exe работать как Node.js и сразу завершиться без окна.
  Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue

  # --- Аргументы ---
  $explicitWorkspace = $null
  $forwardArgs = New-Object 'System.Collections.Generic.List[string]'
  foreach ($value in @($AppArgs)) {
    if ($null -eq $value) { continue }
    $argument = [string]$value
    if ($argument.StartsWith('--workspace=')) {
      $explicitWorkspace = $argument.Substring('--workspace='.Length).Trim('"')
    }
    $forwardArgs.Add($argument)
  }

  # --- Поиск мастерской (не зависит от диска и глубины вложенности) ---
  $workspace = $null
  if ($explicitWorkspace) {
    $full = Resolve-FullPath $explicitWorkspace
    if (-not ($full -and (Test-Workspace $full))) {
      throw ("В указанной папке нет мода или проекта схемы: " + $explicitWorkspace)
    }
    $workspace = $full
  } elseif ($env:WNFH_WORKSPACE) {
    $full = Resolve-FullPath $env:WNFH_WORKSPACE
    if (-not ($full -and (Test-Workspace $full))) {
      throw ("Переменная WNFH_WORKSPACE указывает на неподходящую папку: " + $env:WNFH_WORKSPACE)
    }
    $workspace = $full
  }

  $rememberedFile = Join-Path $dataRoot 'workspace.txt'
  if (-not $workspace) {
    $starts = @($launcherRoot, (Get-Location).Path)
    if ($env:WNFH_LAUNCH_DIR) { $starts += $env:WNFH_LAUNCH_DIR }
    foreach ($start in $starts) {
      $found = Find-WorkspaceUp $start
      if ($found) { $workspace = $found; break }
    }
  }
  if (-not $workspace -and (Test-Path -LiteralPath $rememberedFile -PathType Leaf)) {
    try {
      $saved = (Get-Content -LiteralPath $rememberedFile -Raw -Encoding UTF8).Trim()
      $full = Resolve-FullPath $saved
      if ($full -and (Test-Workspace $full)) { $workspace = $full }
    } catch { }
  }
  $isSmoke = $forwardArgs.Contains('--smoke')
  if (-not $workspace -and -not $isSmoke -and -not $env:GEN_SHTAB_NO_PROMPT -and -not [Console]::IsInputRedirected) {
    Write-Host ""
    Write-Host "Не удалось автоматически найти папку мастерской мода." -ForegroundColor Yellow
    Write-Host "Нужна папка, в которой есть «Мы не отсюда\wnfh» и «Не должно попасть в релиз\СхемМастер\wnfh_scheme.project.json»."
    $typed = Read-Host "Введите путь к ней (или нажмите Enter, чтобы продолжить без указания пути)"
    if ($typed) {
      $full = Resolve-FullPath ($typed.Trim().Trim('"'))
      if (-not ($full -and (Test-Workspace $full))) {
        throw ("В указанной папке нет мода или проекта схемы: " + $typed)
      }
      $workspace = $full
      try {
        $configDir = Split-Path -Parent $rememberedFile
        if (-not (Test-Path -LiteralPath $configDir)) {
          New-Item -ItemType Directory -Path $configDir -Force | Out-Null
        }
        Set-Content -LiteralPath $rememberedFile -Value $workspace -Encoding UTF8
      } catch { }
    }
  }

  # --- Манифест встроенной сборки ---
  $manifest = $null
  $prebuiltDir = Join-Path $launcherRoot 'prebuilt'
  $manifestPath = Join-Path $prebuiltDir 'manifest.json'
  $sevenZipExe = Join-Path $prebuiltDir 'tools\7za.exe'
  if (-not (Test-Path -LiteralPath $sevenZipExe -PathType Leaf)) {
    $sevenZipCommand = Get-Command 7za.exe -ErrorAction SilentlyContinue
    if ($sevenZipCommand) { $sevenZipExe = $sevenZipCommand.Source } else { $sevenZipExe = $null }
  }
  if (Test-Path -LiteralPath $manifestPath -PathType Leaf) {
    try {
      $manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
    } catch {
      Write-Host ("[ГенШтаб] Не удалось прочитать prebuilt\manifest.json: " + $_.Exception.Message) -ForegroundColor Yellow
      $manifest = $null
    }
  }

  $runtimeRoot = Join-Path $dataRoot 'runtime'
  $localAppDir = Join-Path $launcherRoot 'release\app'
  $localExe = Join-Path $localAppDir 'GenShtab.exe'
  $localVersionFile = Join-Path $localAppDir 'runtime-version.txt'
  $localId = $null
  if ((Test-Path -LiteralPath $localExe -PathType Leaf) -and (Test-Path -LiteralPath $localVersionFile -PathType Leaf)) {
    try {
      $localId = (Get-Content -LiteralPath $localVersionFile -Raw -Encoding ASCII).Trim()
      if (-not $localId) { $localId = $null }
    } catch { $localId = $null }
  }

  $useLocal = $false
  if ($localId) {
    if (-not $manifest -or -not (Get-Prop $manifest 'runtimeId')) {
      $useLocal = $true
    } else {
      $localStamp = Get-RuntimeStamp $localId
      $prebuiltStamp = Get-RuntimeStamp ([string](Get-Prop $manifest 'runtimeId'))
      if ($localStamp -ge $prebuiltStamp) { $useLocal = $true }
    }
  }

  $exe = $null
  if ($useLocal) {
    # Локальная сборка разработчика (release\app) — копируем в LocalAppData,
    # чтобы Electron не запускался из папки с меткой Low integrity.
    $cacheDir = Join-Path $runtimeRoot $localId
    $exe = Join-Path $cacheDir 'GenShtab.exe'
    $readyFile = Join-Path $cacheDir '.ready'
    if (-not ((Test-Path -LiteralPath $exe -PathType Leaf) -and (Test-Path -LiteralPath $readyFile -PathType Leaf))) {
      Write-Info "Первый запуск этой сборки: готовлю быстрый runtime (один раз)..."
      if (Test-Path -LiteralPath $cacheDir) {
        Remove-Item -LiteralPath $cacheDir -Recurse -Force
      }
      New-Item -ItemType Directory -Path $cacheDir -Force | Out-Null
      & robocopy $localAppDir $cacheDir /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
      if ($LASTEXITCODE -ge 8) {
        throw ("Не удалось скопировать runtime в " + $cacheDir + " (robocopy, код " + $LASTEXITCODE + ").")
      }
      Set-Content -LiteralPath $readyFile -Value 'ok' -Encoding ASCII
    }
  }

  if (-not $exe -and $manifest) {
    # Встроенная сборка из репозитория (prebuilt\runtime.7z.001, .002, ...).
    $parts = @(Get-Prop $manifest 'parts')
    $runtimeId = [string](Get-Prop $manifest 'runtimeId')
    $archiveHash = [string](Get-Prop $manifest 'sha256')
    $cacheKey = [string](Get-Prop $manifest 'cacheKey')
    if (-not $cacheKey) { $cacheKey = $runtimeId }
    $cacheName = 'prebuilt-' + $cacheKey
    $cacheDir = Join-Path $runtimeRoot $cacheName
    $exe = Join-Path $cacheDir 'GenShtab.exe'
    $readyFile = Join-Path $cacheDir '.ready'

    if (-not ((Test-Path -LiteralPath $exe -PathType Leaf) -and (Test-Path -LiteralPath $readyFile -PathType Leaf))) {
      if (-not $parts -or $parts.Count -eq 0) {
        throw "В prebuilt\manifest.json не перечислены части архива встроенной сборки."
      }
      Write-Info "Первый запуск: распаковываю встроенную сборку (один раз, это может занять немного времени)..."
      $staging = $cacheDir + '.extracting'
      $combinedArchive = $null
      $temporaryArchive = $false
      try {
        if ($parts.Count -eq 1) {
          $combinedArchive = Join-Path $prebuiltDir ([string]$parts[0])
          if (-not (Test-Path -LiteralPath $combinedArchive -PathType Leaf)) {
            throw ("Не найден файл встроенной сборки: " + $combinedArchive + ". Скачайте репозиторий заново — возможно, архив докачан не полностью.")
          }
        } else {
          $packagesDir = Join-Path $dataRoot 'packages'
          New-Item -ItemType Directory -Path $packagesDir -Force | Out-Null
          $combinedArchive = Join-Path $packagesDir ('runtime-' + [Guid]::NewGuid().ToString('N') + '.7z')
          $temporaryArchive = $true
          $output = [IO.File]::Open($combinedArchive, [IO.FileMode]::Create, [IO.FileAccess]::Write, [IO.FileShare]::None)
          try {
            foreach ($part in $parts) {
              $partPath = Join-Path $prebuiltDir ([string]$part)
              if (-not (Test-Path -LiteralPath $partPath -PathType Leaf)) {
                throw ("Не найден файл встроенной сборки: " + $partPath + ". Скачайте репозиторий заново — возможно, архив докачан не полностью.")
              }
              $input = [IO.File]::OpenRead($partPath)
              try { $input.CopyTo($output) } finally { $input.Close() }
            }
          } finally {
            $output.Close()
          }
        }

        if ($archiveHash) {
          $actualHash = (Get-FileHash -LiteralPath $combinedArchive -Algorithm SHA256).Hash.ToLowerInvariant()
          if ($actualHash -ne $archiveHash.ToLowerInvariant()) {
            throw "Встроенная сборка повреждена: контрольная сумма не совпала. Скачайте репозиторий заново."
          }
        }

        Extract-SevenZip -Archive $combinedArchive -Destination $staging -ExpectedFile 'GenShtab.exe' -Description 'встроенную сборку' -SevenZip $sevenZipExe
        if (Test-Path -LiteralPath $cacheDir) {
          Remove-Item -LiteralPath $cacheDir -Recurse -Force
        }
        Move-Item -LiteralPath $staging -Destination $cacheDir
        Set-Content -LiteralPath $readyFile -Value 'ok' -Encoding ASCII
      } finally {
        if ($temporaryArchive -and $combinedArchive -and (Test-Path -LiteralPath $combinedArchive)) {
          Remove-Item -LiteralPath $combinedArchive -Force -ErrorAction SilentlyContinue
        }
        if (Test-Path -LiteralPath $staging) {
          Remove-Item -LiteralPath $staging -Recurse -Force -ErrorAction SilentlyContinue
        }
      }

      try {
        Get-ChildItem -LiteralPath $runtimeRoot -Directory -ErrorAction SilentlyContinue |
          Where-Object { $_.Name -like 'prebuilt-*' -and $_.Name -ne $cacheName } |
          ForEach-Object { Remove-Item -LiteralPath $_.FullName -Recurse -Force -ErrorAction SilentlyContinue }
      } catch { }
    }
  }

  if (-not $exe) {
    # Запасной путь для старых локальных сборок: release\GenShtab-portable.exe.
    $portable = Join-Path $launcherRoot 'release\GenShtab-portable.exe'
    if (Test-Path -LiteralPath $portable -PathType Leaf) {
      Write-Info "Готовой встроенной сборки нет — копирую release\GenShtab-portable.exe (один раз)..."
      $cacheDir = Join-Path $dataRoot 'app'
      if (-not (Test-Path -LiteralPath $cacheDir)) {
        New-Item -ItemType Directory -Path $cacheDir -Force | Out-Null
      }
      $cacheExe = Join-Path $cacheDir 'GenShtab.exe'
      $needsCopy = $true
      if (Test-Path -LiteralPath $cacheExe -PathType Leaf) {
        try {
          if ((Get-Item -LiteralPath $cacheExe).Length -eq (Get-Item -LiteralPath $portable).Length) { $needsCopy = $false }
        } catch { }
      }
      if ($needsCopy) {
        Copy-Item -LiteralPath $portable -Destination $cacheExe -Force
      }
      $exe = $cacheExe
    } else {
      throw "Не найдена ни встроенная сборка (prebuilt\manifest.json), ни release\app, ни release\GenShtab-portable.exe. Скачайте репозиторий заново или соберите приложение (pnpm install; pnpm dist)."
    }
  }

  # --- Встроенный Python (необязателен, если в системе уже есть Python 3.8+) ---
  $bundledPython = $null
  $bundledPythonHome = $null
  if (-not $env:WNFH_PYTHON -and $manifest) {
    $pythonInfo = Get-Prop $manifest 'python'
    if ($pythonInfo) {
      $pythonArchiveName = [string](Get-Prop $pythonInfo 'archive')
      $pythonVersion = [string](Get-Prop $pythonInfo 'version')
      $pythonHash = [string](Get-Prop $pythonInfo 'sha256')
      if ($pythonArchiveName) {
        $pythonArchive = Join-Path $prebuiltDir $pythonArchiveName
        if (Test-Path -LiteralPath $pythonArchive -PathType Leaf) {
          $pythonKey = 'python-' + $pythonVersion
          if ($pythonHash) {
            $pythonKey = $pythonKey + '-' + $pythonHash.Substring(0, [Math]::Min(8, $pythonHash.Length))
          }
          $pythonRoot = Join-Path $dataRoot 'python'
          $pythonDir = Join-Path $pythonRoot $pythonKey
          $pythonExePath = Join-Path $pythonDir 'python.exe'
          $pythonReady = Join-Path $pythonDir '.ready'
          if (-not ((Test-Path -LiteralPath $pythonExePath -PathType Leaf) -and (Test-Path -LiteralPath $pythonReady -PathType Leaf))) {
            $pythonStaging = $pythonDir + '.extracting'
            try {
              Write-Info "Первый запуск: распаковываю встроенный Python (один раз)..."
              if ($pythonHash) {
                $actualPythonHash = (Get-FileHash -LiteralPath $pythonArchive -Algorithm SHA256).Hash.ToLowerInvariant()
                if ($actualPythonHash -ne $pythonHash.ToLowerInvariant()) {
                  throw "Архив встроенного Python повреждён: контрольная сумма не совпала."
                }
              }
              Extract-SevenZip -Archive $pythonArchive -Destination $pythonStaging -ExpectedFile 'python.exe' -Description 'встроенный Python' -SevenZip $sevenZipExe
              if (Test-Path -LiteralPath $pythonDir) {
                Remove-Item -LiteralPath $pythonDir -Recurse -Force
              }
              Move-Item -LiteralPath $pythonStaging -Destination $pythonDir
              Set-Content -LiteralPath $pythonReady -Value 'ok' -Encoding ASCII
            } catch {
              Write-Host ("[ГенШтаб] Не удалось подготовить встроенный Python: " + $_.Exception.Message) -ForegroundColor Yellow
            } finally {
              if (Test-Path -LiteralPath $pythonStaging) {
                Remove-Item -LiteralPath $pythonStaging -Recurse -Force -ErrorAction SilentlyContinue
              }
            }
          }
          if (Test-Path -LiteralPath $pythonExePath -PathType Leaf) {
            $bundledPython = $pythonExePath
            $bundledPythonHome = $pythonDir
          }
        }
      }
    }
  }

  if ($bundledPython) {
    $env:WNFH_PYTHON = $bundledPython
    $env:PYTHONHOME = $bundledPythonHome
    $env:PYTHONNOUSERSITE = '1'
  } else {
    $hasPython = $false
    if ($env:WNFH_PYTHON) {
      $overridePython = Resolve-FullPath $env:WNFH_PYTHON
      if ($overridePython -and (Test-Path -LiteralPath $overridePython -PathType Leaf)) {
        $env:WNFH_PYTHON = $overridePython
        $hasPython = $true
      } else {
        Write-Host ("[ГенШтаб] WNFH_PYTHON указывает на несуществующий файл: " + $env:WNFH_PYTHON) -ForegroundColor Yellow
        Remove-Item Env:WNFH_PYTHON -ErrorAction SilentlyContinue
      }
    }
    if (-not $hasPython) {
      $pyCommand = Get-Command py.exe -ErrorAction SilentlyContinue
      if ($pyCommand) {
        & $pyCommand.Source -3 -c "import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)" 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { $hasPython = $true }
      }
    }
    if (-not $hasPython) {
      $pythonCommand = Get-Command python.exe -ErrorAction SilentlyContinue
      if ($pythonCommand) {
        & $pythonCommand.Source -c "import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)" 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { $hasPython = $true }
      }
    }
    if (-not $hasPython) {
      throw "Не найден Python 3.8+ (ни встроенный, ни системный). Установите Python с https://www.python.org/downloads/ или скачайте репозиторий заново — в нём должен быть встроенный Python."
    }
  }

  # --- Запуск ---
  $launchArgs = New-Object 'System.Collections.Generic.List[string]'
  if ($workspace -and -not $explicitWorkspace) {
    $launchArgs.Add("--workspace=$workspace")
  }
  foreach ($argument in $forwardArgs) {
    $launchArgs.Add($argument)
  }
  if ($env:GEN_SHTAB_DEBUG) {
    Write-Info ("Мастерская: " + $workspace)
    Write-Info ("Исполняемый файл: " + $exe)
    if ($env:WNFH_PYTHON) { Write-Info ("Python: " + $env:WNFH_PYTHON) }
  }

  if ($launchArgs.Count -gt 0) {
    $quotedArgs = New-Object 'System.Collections.Generic.List[string]'
    foreach ($argument in $launchArgs) {
      $quotedArgs.Add((Quote-Arg $argument))
    }
    $argumentLine = ($quotedArgs -join ' ')
    Start-Process -FilePath $exe -ArgumentList $argumentLine -WorkingDirectory $launcherRoot | Out-Null
  } else {
    Start-Process -FilePath $exe -WorkingDirectory $launcherRoot | Out-Null
  }

  exit 0
} catch {
  Write-Host ""
  Write-Host ("ГенШтаб не запустился: " + $_.Exception.Message) -ForegroundColor Red
  Write-Host ""
  exit 1
}
