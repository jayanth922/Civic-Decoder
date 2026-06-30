#!/usr/bin/env bash
# Provision Amazon Aurora PostgreSQL Serverless v2 (publicly accessible) for Civic Decoder.
#
# Prereqs: `aws configure` done, IAM perms for RDS + EC2. Run once:
#   bash scripts/provision-aurora.sh
#
# At the end it prints a DATABASE_URL. It targets your DEFAULT VPC and opens 5432
# (demo-grade). Lock down or delete after the hackathon (see teardown at bottom).
set -euo pipefail

REGION="${AWS_REGION:-us-east-1}"
CLUSTER_ID="civic-decoder"
INSTANCE_ID="civic-decoder-1"
DB_NAME="civic"
MASTER_USER="civicadmin"
SG_NAME="civic-decoder-sg"
SUBNET_GROUP="civic-decoder-subnets"
# Strong-ish random password, alphanumeric only (no pipe -> safe under pipefail).
MASTER_PASS="$(openssl rand -hex 16)Aa1"

echo "Region: $REGION"
echo "==> Identity:"; aws sts get-caller-identity --region "$REGION" --output text --query 'Arn'

# 1. Default VPC + its subnets
VPC_ID=$(aws ec2 describe-vpcs --region "$REGION" --filters Name=isDefault,Values=true \
  --query 'Vpcs[0].VpcId' --output text)
[ "$VPC_ID" = "None" ] && { echo "No default VPC found — create one or set up a VPC."; exit 1; }
echo "==> Default VPC: $VPC_ID"
SUBNET_IDS=$(aws ec2 describe-subnets --region "$REGION" \
  --filters Name=vpc-id,Values="$VPC_ID" --query 'Subnets[].SubnetId' --output text)
echo "==> Subnets: $SUBNET_IDS"

# 2. Security group allowing Postgres 5432 (demo: from anywhere)
SG_ID=$(aws ec2 describe-security-groups --region "$REGION" \
  --filters Name=group-name,Values="$SG_NAME" Name=vpc-id,Values="$VPC_ID" \
  --query 'SecurityGroups[0].GroupId' --output text 2>/dev/null || echo "None")
if [ "$SG_ID" = "None" ] || [ -z "$SG_ID" ]; then
  SG_ID=$(aws ec2 create-security-group --region "$REGION" --group-name "$SG_NAME" \
    --description "Civic Decoder Aurora access" --vpc-id "$VPC_ID" --query 'GroupId' --output text)
  aws ec2 authorize-security-group-ingress --region "$REGION" --group-id "$SG_ID" \
    --protocol tcp --port 5432 --cidr 0.0.0.0/0 >/dev/null
fi
echo "==> Security group: $SG_ID (5432 open)"

# 3. DB subnet group
aws rds create-db-subnet-group --region "$REGION" \
  --db-subnet-group-name "$SUBNET_GROUP" \
  --db-subnet-group-description "Civic Decoder" \
  --subnet-ids $SUBNET_IDS >/dev/null 2>&1 || echo "   (subnet group exists)"

# 4. Aurora PostgreSQL cluster (Serverless v2, scale 0.5–4 ACU)
if ! aws rds describe-db-clusters --region "$REGION" --db-cluster-identifier "$CLUSTER_ID" >/dev/null 2>&1; then
  echo "==> Creating cluster $CLUSTER_ID ..."
  aws rds create-db-cluster --region "$REGION" \
    --db-cluster-identifier "$CLUSTER_ID" \
    --engine aurora-postgresql \
    --database-name "$DB_NAME" \
    --master-username "$MASTER_USER" \
    --master-user-password "$MASTER_PASS" \
    --serverless-v2-scaling-configuration MinCapacity=0.5,MaxCapacity=4 \
    --db-subnet-group-name "$SUBNET_GROUP" \
    --vpc-security-group-ids "$SG_ID" >/dev/null
  echo "$MASTER_PASS" > .aurora-password
  echo "   master password saved to .aurora-password (gitignored)"
else
  echo "==> Cluster exists; reusing. (Password in .aurora-password if created here.)"
  MASTER_PASS="$(cat .aurora-password 2>/dev/null || echo "$MASTER_PASS")"
fi

# 5. Serverless v2 writer instance (publicly accessible)
if ! aws rds describe-db-instances --region "$REGION" --db-instance-identifier "$INSTANCE_ID" >/dev/null 2>&1; then
  echo "==> Creating instance $INSTANCE_ID (db.serverless) ..."
  aws rds create-db-instance --region "$REGION" \
    --db-instance-identifier "$INSTANCE_ID" \
    --db-cluster-identifier "$CLUSTER_ID" \
    --engine aurora-postgresql \
    --db-instance-class db.serverless \
    --publicly-accessible >/dev/null
fi

echo "==> Waiting for instance to become available (this takes ~5-10 min) ..."
aws rds wait db-instance-available --region "$REGION" --db-instance-identifier "$INSTANCE_ID"

ENDPOINT=$(aws rds describe-db-clusters --region "$REGION" \
  --db-cluster-identifier "$CLUSTER_ID" --query 'DBClusters[0].Endpoint' --output text)

echo ""
echo "================ AURORA READY ================"
echo "DATABASE_URL=postgres://${MASTER_USER}:${MASTER_PASS}@${ENDPOINT}:5432/${DB_NAME}"
echo "=============================================="
echo "Next: put that in .env.local, then: npm run db:setup && npm run seed"
echo ""
echo "Teardown when done:"
echo "  aws rds delete-db-instance --region $REGION --db-instance-identifier $INSTANCE_ID --skip-final-snapshot"
echo "  aws rds delete-db-cluster  --region $REGION --db-cluster-identifier $CLUSTER_ID --skip-final-snapshot"
