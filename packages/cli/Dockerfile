FROM alpine AS base

ARG BUN_RUNTIME_TRANSPILER_CACHE_PATH=0
ENV BUN_RUNTIME_TRANSPILER_CACHE_PATH=${BUN_RUNTIME_TRANSPILER_CACHE_PATH}
RUN apk add --no-cache libgcc libstdc++

FROM base AS build-amd64
COPY dist/cli-linux-x64-baseline-musl/bin/cccode /usr/local/bin/cccode

FROM base AS build-arm64
COPY dist/cli-linux-arm64-musl/bin/cccode /usr/local/bin/cccode

ARG TARGETARCH
FROM build-${TARGETARCH}
RUN ln -s cccode /usr/local/bin/cccode2 && ln -s cccode /usr/local/bin/opencode && cccode --version && cccode2 --version
ENTRYPOINT ["cccode"]
