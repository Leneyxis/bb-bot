variable "tenancy_ocid" {
  type        = string
  description = "Tenancy OCID (Oracle Console: Administration → Tenancy Details)."
}

variable "user_ocid" {
  type        = string
  description = "API user's OCID (Identity → Users → your user)."
}

variable "fingerprint" {
  type        = string
  description = "API key fingerprint from your OCI user."
}

variable "private_key_path" {
  type        = string
  description = "Path to the PEM private key matching the fingerprint (~/.oci/oci_api_key.pem or similar)."
}

variable "region" {
  type        = string
  description = "Region identifier, e.g. us-ashburn-1, us-phoenix-1."
}

variable "compartment_ocid" {
  type        = string
  description = "Compartment where resources are created (often same as tenancy or a child compartment)."
}

variable "ssh_public_key" {
  type        = string
  description = "Single-line SSH public key (e.g. contents of ~/.ssh/id_ed25519.pub) for ubuntu login."
}

variable "ssh_ingress_cidr" {
  type        = string
  description = "CIDR allowed to SSH (use your public IP /32, e.g. 203.0.113.50/32)."
}

variable "vcn_cidr" {
  type        = string
  default     = "10.0.0.0/16"
  description = "VCN IPv4 CIDR."
}

variable "public_subnet_cidr" {
  type        = string
  default     = "10.0.0.0/24"
  description = "Public subnet CIDR inside the VCN."
}

variable "instance_shape_config" {
  type = object({
    ocpus         = number
    memory_in_gbs = number
  })
  default = {
    ocpus         = 1
    memory_in_gbs = 6
  }
  description = "Ampere A1 Flex shape (Always Free pool: keep total account OCPU/RAM within free limits)."
}
