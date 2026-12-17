$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting SorolPay v2..."
Start-Process -FilePath "npm" -ArgumentList "--workspace=@sorolpay/api run start" -WorkingDirectory $root
Start-Process -FilePath "npm" -ArgumentList "--workspace=@sorolpay/web run start" -WorkingDirectory $root

Write-Host ""
Write-Host "SorolPay v2 servers launching:"
Write-Host "  Web App     : http://localhost:3000"
Write-Host "  Merchant    : http://localhost:3000/sign-in  (demo@sorolpay.com / demo123)"
Write-Host "  Super Admin : http://localhost:3000/admin/sign-in  (admin@sorolpay.com / admin123)"
Write-Host "  NestJS API  : http://localhost:4000"
Write-Host "  Swagger Docs: http://localhost:4000/api/docs"
