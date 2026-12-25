# CloudPilot Terraform

Terraform definitions for the AWS deployment of CloudPilot.

## Status

These files were used for a temporary EKS deployment in September 2026. It has been destroyed to avoid ongoing charges, so nothing is running on AWS now.

`terraform apply` creates resources that cost money. Do not run it unless you mean to deploy again.

## Infrastructure

- VPC
- public/private subnets
- route tables
- security groups
- ECR
- EKS
- worker nodes
- storage
- ingress/load balancing
- IAM roles and policies

## Cost safety

Nothing is running, so there are no AWS charges. Pull requests only check the format and validate the files.

## Development environment

Example non-secret configuration:

`environments/dev/dev.tfvars.example`

A real local override file may later be created as:

`environments/dev/dev.tfvars`

That file is intentionally ignored by Git.

Example validation command:

```text
terraform plan -var-file="environments/dev/dev.tfvars"
```
