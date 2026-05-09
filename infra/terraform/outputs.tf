output "instance_public_ip" {
  value       = oci_core_instance.bot.public_ip
  description = "SSH: ssh ubuntu@<this-ip>"
}

output "instance_ocid" {
  value       = oci_core_instance.bot.id
  description = "Compute instance OCID."
}

output "vcn_id" {
  value = oci_core_vcn.this.id
}
