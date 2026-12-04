#!/usr/bin/env bash
# Execute no Cloud Shell do Google com a conta autorizada no projeto Firebase.
set -euo pipefail
umask 077
aws_account=${1:?Informe o ID da conta AWS}
[[ $aws_account =~ ^[0-9]{12}$ ]] || { echo "ID da conta AWS inválido" >&2; exit 2; }
project=${FIREBASE_PROJECT_ID:-vozdocliente-ia}
role=vozdocliente-ia-lambda
pool=vozdocliente-aws
provider=lambda
service_account="vozdocliente-aws@${project}.iam.gserviceaccount.com"
project_number=$(gcloud projects describe "$project" --format='value(projectNumber)')
pool_resource="projects/${project_number}/locations/global/workloadIdentityPools/${pool}"

gcloud services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com --project="$project" --quiet
if ! gcloud iam service-accounts describe "$service_account" --project="$project" >/dev/null 2>&1; then
    gcloud iam service-accounts create vozdocliente-aws --display-name="VozDoCliente IA na Lambda" --project="$project"
fi
for permission in roles/datastore.user roles/firebaseauth.viewer; do
    gcloud projects add-iam-policy-binding "$project" --member="serviceAccount:${service_account}" \
        --role="$permission" --condition=None --format=none
done
if ! gcloud iam workload-identity-pools describe "$pool" --location=global --project="$project" >/dev/null 2>&1; then
    gcloud iam workload-identity-pools create "$pool" --location=global --display-name="VozDoCliente IA AWS" --project="$project"
fi
if ! gcloud iam workload-identity-pools providers describe "$provider" --workload-identity-pool="$pool" \
    --location=global --project="$project" >/dev/null 2>&1; then
    gcloud iam workload-identity-pools providers create-aws "$provider" --project="$project" --location=global \
        --workload-identity-pool="$pool" --account-id="$aws_account" \
        --attribute-mapping="google.subject=assertion.arn,attribute.aws_role=assertion.arn.extract('assumed-role/{role_name}/')" \
        --attribute-condition="assertion.arn.startsWith('arn:aws:sts::${aws_account}:assumed-role/${role}/')"
fi
gcloud iam service-accounts add-iam-policy-binding "$service_account" --project="$project" \
    --role=roles/iam.workloadIdentityUser --member="principalSet://iam.googleapis.com/${pool_resource}/attribute.aws_role/${role}" \
    --format=none

gcloud iam workload-identity-pools create-cred-config "${pool_resource}/providers/${provider}" \
    --service-account="$service_account" --aws --output-file="${2:-firebase-adc.json}"
