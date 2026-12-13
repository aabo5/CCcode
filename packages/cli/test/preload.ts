// Baseline fixtures use fake/local models; strict free-only is tested explicitly in core.
process.env.CCCODE_FREE_ONLY = "0"
delete process.env.CCCODE_UPDATE_URL
