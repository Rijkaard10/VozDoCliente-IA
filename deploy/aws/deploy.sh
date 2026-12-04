#!/usr/bin/env bash
# Execute com a sessão autenticada do AWS CloudShell.
set -euo pipefail
umask 077
export AWS_PAGER=""
export AWS_DEFAULT_REGION="${AWS_DEFAULT_REGION:-us-east-2}"

function_name=vozdocliente-ia
role_name=vozdocliente-ia-lambda
logs="/aws/lambda/${function_name}"
account=$(aws sts get-caller-identity --query Account --output text)
log_arn="arn:aws:logs:${AWS_DEFAULT_REGION}:${account}:log-group:${logs}:log-stream:*"

if ! role_arn=$(aws iam get-role --role-name "$role_name" --query Role.Arn --output text 2>/dev/null); then
    role_arn=$(aws iam create-role --role-name "$role_name" --query Role.Arn --output text \
        --assume-role-policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}')
    aws iam wait role-exists --role-name "$role_name"
fi
aws iam put-role-policy --role-name "$role_name" --policy-name VozDoClienteLogWrites \
    --policy-document "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Action\":[\"logs:CreateLogStream\",\"logs:PutLogEvents\"],\"Resource\":\"${log_arn}\"}]}"

if [[ ${1:-} == role ]]; then
    printf '%s\n' "$role_arn"
    exit 0
fi

if [[ $# != 4 ]]; then
    echo "Uso: $0 pacote.zip firebase-adc.json caminho-do-arquivo-com-a-chave-do-Gemini firebase-web-api-key" >&2
    exit 2
fi
archive=$1
firebase_adc=$2
gemini_key_file=$3
firebase_api_key=$4
firebase_project=${FIREBASE_PROJECT_ID:-vozdocliente-ia}
temp=$(mktemp -d)
trap 'rm -f "$temp/function.zip" "$temp/environment.json"; rmdir "$temp"' EXIT
cp -- "$archive" "$temp/function.zip"

python3 - "$temp" "$firebase_adc" "$gemini_key_file" "$firebase_api_key" "$firebase_project" <<'PY'
import json
import secrets
import sys
import zipfile
from pathlib import Path

workspace, adc_file, key_file, api_key, project_id = sys.argv[1:]
workspace = Path(workspace)
credential_config = json.loads(Path(adc_file).read_text(encoding="utf-8"))
if credential_config.get("type") != "external_account":
    raise SystemExit("O Firebase requer um arquivo de configuração de federação, sem chave privada.")
gemini_key = Path(key_file).read_text(encoding="utf-8-sig").strip()
if not gemini_key:
    raise SystemExit("A chave do Gemini está vazia.")
with zipfile.ZipFile(workspace / "function.zip", "a", compression=zipfile.ZIP_DEFLATED) as bundle:
    bundle.writestr("firebase-adc.json", json.dumps(credential_config))
(workspace / "environment.json").write_text(json.dumps({"Variables": {
    "APP_ENV": "production",
    "AI_PROVIDER": "gemini",
    "FIREBASE_PROJECT_ID": project_id,
    "FIREBASE_WEB_API_KEY": api_key,
    "GOOGLE_APPLICATION_CREDENTIALS": "/var/task/firebase-adc.json",
    "GEMINI_API_KEY": gemini_key,
    "RATE_LIMIT_HMAC_SECRET": secrets.token_urlsafe(32),
}}), encoding="utf-8")
PY

if [[ $(aws logs describe-log-groups --log-group-name-prefix "$logs" --query "length(logGroups[?logGroupName=='$logs'])" --output text) == 0 ]]; then
    aws logs create-log-group --log-group-name "$logs"
fi
aws logs put-retention-policy --log-group-name "$logs" --retention-in-days 7

if aws lambda get-function-configuration --function-name "$function_name" --query State --output text >/dev/null 2>&1; then
    aws lambda update-function-code --function-name "$function_name" --zip-file "fileb://$temp/function.zip" --query LastUpdateStatus
    aws lambda wait function-updated-v2 --function-name "$function_name"
    aws lambda update-function-configuration --function-name "$function_name" --role "$role_arn" \
        --runtime python3.12 --handler backend.lambda_handler.handler --timeout 40 --memory-size 512 \
        --environment "file://$temp/environment.json" --query LastUpdateStatus
    aws lambda wait function-updated-v2 --function-name "$function_name"
else
    for retry in {1..6}; do
        if result=$(aws lambda create-function --function-name "$function_name" --runtime python3.12 \
            --handler backend.lambda_handler.handler --architectures x86_64 --role "$role_arn" --timeout 40 \
            --memory-size 512 --zip-file "fileb://$temp/function.zip" --environment "file://$temp/environment.json" \
            --query State --output text 2>&1); then
            break
        fi
        if [[ $retry == 6 || $result != *"cannot be assumed"* ]]; then
            printf '%s\n' "$result" >&2
            exit 1
        fi
        sleep 5
    done
    aws lambda wait function-active-v2 --function-name "$function_name"
fi

if ! url=$(aws lambda get-function-url-config --function-name "$function_name" --query FunctionUrl --output text 2>/dev/null); then
    url=$(aws lambda create-function-url-config --function-name "$function_name" --auth-type NONE --query FunctionUrl --output text)
fi
allow_url() {
    local statement=$1 action=$2
    shift 2
    if ! aws lambda get-policy --function-name "$function_name" --query Policy --output text 2>/dev/null | grep -Fq "\"Sid\":\"$statement\""; then
        aws lambda add-permission --function-name "$function_name" --statement-id "$statement" \
            --action "$action" --principal '*' "$@" --query 'null'
    fi
}
allow_url PublicFunctionUrl lambda:InvokeFunctionUrl --function-url-auth-type NONE
allow_url OnlyViaFunctionUrl lambda:InvokeFunction --invoked-via-function-url

curl --fail --silent --show-error --retry 3 --retry-delay 2 "${url}api/v1/health"
printf '\nFrontend: %s\n' "$url"
