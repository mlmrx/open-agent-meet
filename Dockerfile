FROM node:24-alpine
WORKDIR /app
COPY server.js google.js index.html app.js style.css ./
RUN mkdir /data && chown node /data
USER node
ENV BIND=0.0.0.0 DB=/data/meeting.sqlite
EXPOSE 8787
CMD ["node","server.js"]
