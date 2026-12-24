---
title: "bcftools tutorial"
venue: "HORT615: Genetic Mapping"
date: 2021-02-05
---

A tutorial on how to use [bcftools](https://samtools.github.io/bcftools/) to filter VCF files prior to genetic mapping.

This shell script was written to accompany lectures in the course "Genetic Mapping", taught at the University of Wisconsin-Madison in the spring of 2021. The [tutorial script](/files/bcftools/filtering_demo.sh) can be downloaded, and makes use of an [example marker dataset](/files/bcftools/unfiltered.vcf.gz). The dataset is already compressed with bgzip, so begin Part 1 of the script at the `tabix` step.
