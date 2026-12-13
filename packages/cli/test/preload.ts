// Baseline fixtures use fake/local models; strict free-only is tested explicitly in core.
// The bypass is dev/test-only: production builds ignore CCCODE_FREE_ONLY=0.
process.env.NODE_ENV = "test"
process.env.CCCODE_FREE_ONLY = "0"
delete process.env.CCCODE_UPDATE_URL
