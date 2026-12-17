#Requires -Version 5.1
<#
.SYNOPSIS
  One-shot AWS setup for Mots: DynamoDB table (CloudFormation), IAM service
  role, Amplify app connected to the GitHub repo, environment variables, and
  the first build.

.PREREQUISITES (one-time, needs your AWS account)
  1. Install the AWS CLI v2:  https://aws.amazon.com/cli/  (or `winget install Amazon.AWSCLI`)
  2. `aws configure`  (Access Key + Secret + region eu-west-1)
  3. A GitHub classic personal access token with scopes `repo` and
     `admin:repo_hook`: https://github.com/settings/tokens
     (Amplify uses it to connect the repository and set up the webhook.
     Revoke it afterwards if you like.)

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts/setup-aws.ps1 -GitHubToken ghp_xxxxxxxx
  # or from an already-open PowerShell:
  .\scripts\setup-aws.ps1 -GitHubToken ghp_xxxxxxxx -Region eu-west-1

.NOTES
  The GitHub repository itself never contains secrets; this script creates the
  production "authentication method": the Amplify app reaches DynamoDB only
  through the IAM service role created below.
#>
param(
  [Parameter(Mandatory = $true)]
  [string]$GitHubToken,

  [string]$Region,
  [string]$TableName = "MotsApp",
  [string]$Repo = "lucian-sins/mots",
  [string]$AppName = "mots"
)

$ErrorActionPreference = "Stop"

# Use the CLI's configured region (set by `aws login` / `aws configure`) unless
# one is passed explicitly. New AWS-experience projects live in a single
# assigned region (Spain -> eu-north-1) — never guess a different one.
if (-not $Region) {
  $Region = (& aws configure get region 2>$null | Select-Object -First 1)
  if (-not $Region) { $Region = "eu-west-1" }
  $Region = $Region.Trim()
}
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $scriptDir

function Assert-Aws([string[]]$arguments) {
  & aws @arguments | Out-Host
  if ($LASTEXITCODE -ne 0) { throw "aws $($arguments -join ' ') failed (exit $LASTEXITCODE)" }
}

Write-Host ""
Write-Host "============================================================"
Write-Host " Mots AWS setup — region $Region"
Write-Host "============================================================"
Write-Host ""

# --- 1. AWS identity -------------------------------------------------------
Write-Host "==> Checking AWS identity..."
$identity = aws sts get-caller-identity --output json | ConvertFrom-Json
Write-Host "    Account: $($identity.Account)   ARN: $($identity.Arn)"

# --- 2. DynamoDB table (CloudFormation) -------------------------------------
$stack = "mots-dynamodb"
aws cloudformation describe-stacks --stack-name $stack --region $Region *> $null
if ($LASTEXITCODE -eq 0) {
  Write-Host "==> CloudFormation stack '$stack' already exists."
} else {
  Write-Host "==> Creating the DynamoDB table ($TableName) via CloudFormation..."
  $templateUri = "file://" + ($root -replace '\\', '/') + "/infra/dynamodb.yaml"
  Assert-Aws @("cloudformation", "create-stack",
    "--stack-name", $stack,
    "--region", $Region,
    "--template-body", $templateUri,
    "--parameters", "ParameterKey=TableName,ParameterValue=$TableName") | Out-Null
  Write-Host "    Waiting for the stack..."
  aws cloudformation wait stack-create-complete --stack-name $stack --region $Region
  if ($LASTEXITCODE -ne 0) { throw "stack-create-complete wait failed" }
  Write-Host "    Table ready."
}

# --- 3. IAM policy + service role -------------------------------------------
$accountId = $identity.Account
$policyName = "MotsAmplifyDynamoDB"
$roleName = "mots-amplify-service-role"

$policyDoc = (Get-Content (Join-Path $root "infra/service-role-policy.json") -Raw).
  Replace("<region>", $Region).Replace("<account-id>", $accountId)
$tempPolicy = Join-Path $env:TEMP "mots-policy-$accountId.json"
[System.IO.File]::WriteAllText($tempPolicy, $policyDoc)

$policyArn = $null
$existing = aws iam get-policy --policy-arn "arn:aws:iam::${accountId}:policy/$policyName" --output json 2>$null | ConvertFrom-Json
if ($LASTEXITCODE -eq 0) {
  $policyArn = $existing.Policy.Arn
  Write-Host "==> IAM policy '$policyName' already exists."
} else {
  Write-Host "==> Creating IAM policy '$policyName'..."
  $policyArn = (aws iam create-policy --policy-name $policyName --policy-document "file://$tempPolicy" --output json | ConvertFrom-Json).Policy.Arn
}

$trustDoc = '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"amplify.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
$roleArn = $null
$existingRole = aws iam get-role --role-name $roleName --output json 2>$null | ConvertFrom-Json
if ($LASTEXITCODE -eq 0) {
  $roleArn = $existingRole.Role.Arn
  Write-Host "==> IAM role '$roleName' already exists."
} else {
  Write-Host "==> Creating IAM service role '$roleName'..."
  $roleArn = (aws iam create-role --role-name $roleName --assume-role-policy-document $trustDoc --output json | ConvertFrom-Json).Role.Arn
}
aws iam attach-role-policy --role-name $roleName --policy-arn $policyArn *> $null
Write-Host "    Policy attached to the role."

# --- 4. Amplify app ----------------------------------------------------------
$appId = $null
$apps = aws amplify list-apps --region $Region --output json | ConvertFrom-Json
foreach ($app in $apps.apps) {
  if ($app.name -eq $AppName) { $appId = $app.appId }
}

if ($appId) {
  Write-Host "==> Amplify app '$AppName' already exists ($appId)."
} else {
  Write-Host "==> Creating the Amplify app, connected to https://github.com/$Repo ..."
  $created = aws amplify create-app `
    --name $AppName `
    --description "Mots vocabulary study (Astro SSR)" `
    --repository "https://github.com/$Repo" `
    --access-token $GitHubToken `
    --platform WEB_COMPUTE `
    --iam-service-role-arn $roleArn `
    --region $Region `
    --output json | ConvertFrom-Json
  $appId = $created.app.appId
}
Write-Host "    App ID: $appId"

# --- 5. Branch + environment variables ----------------------------------------
aws amplify get-branch --app-id $appId --branch-name main --region $Region *> $null
if ($LASTEXITCODE -ne 0) {
  Write-Host "==> Creating the 'main' branch (auto-build on push)..."
  aws amplify create-branch --app-id $appId --branch-name main --enable-auto-build --region $Region *> $null
}

$appUrl = "https://main.$appId.amplifyapp.com"
Write-Host "==> Setting environment variables..."
aws amplify update-app `
  --app-id $appId `
  --region $Region `
  --environment-variables "APP_URL=$appUrl,DYNAMODB_TABLE=$TableName,AWS_REGION=$Region,_CUSTOM_IMAGE=amplify:al2023" *> $null

# --- 6. First deployment -------------------------------------------------------
Write-Host "==> Starting the first deployment (this takes a few minutes)..."
aws amplify start-deployment --app-id $appId --branch-name main --region $Region *> $null
if ($LASTEXITCODE -ne 0) {
  Write-Host "    Could not start it from here — push any commit to the repo instead"
  Write-Host "    (auto-build is enabled), e.g. `git commit --allow-empty -m 'trigger build' && git push`"
}

# --- 7. Summary -----------------------------------------------------------------
Write-Host ""
Write-Host "============================================================"
Write-Host " Done. Next steps:"
Write-Host "============================================================"
Write-Host "  1. Watch the build:  https://$Region.console.aws.amazon.com/amplify/home`#$appId"
Write-Host "  2. App URL:          $appUrl"
Write-Host "  3. Allow your email (after the table is ready):"
Write-Host "       node scripts/admin.mjs allow you@example.com"
Write-Host "  4. Open the app, sign in with that email, create your password."
Write-Host ""
Write-Host "  Notes:"
Write-Host "   - APP_URL is set to the default Amplify domain. If you add a custom"
Write-Host "     domain later, update the APP_URL environment variable and redeploy."
Write-Host "   - You can revoke the GitHub token after this script finishes;"
Write-Host "     Amplify stores its own copy for deployments."
