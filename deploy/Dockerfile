# A validated native archive is the entire build context.
FROM gcr.io/distroless/static-debian13:nonroot@sha256:8ce6dd87e9823c5b48dcfb2c8604714ccb351ce59607327bcc4957448da279b5
COPY --chmod=0555 wellnesslog /wellnesslog
COPY LICENSE NOTICES.txt VERSION build.cdx.json runtime.cdx.json third-party-licenses.txt /usr/share/doc/wellnesslog/
COPY public/ /usr/share/doc/wellnesslog/public/
COPY docs/licensing.md /usr/share/doc/wellnesslog/docs/
USER 65532:65532
ENTRYPOINT ["/wellnesslog"]
