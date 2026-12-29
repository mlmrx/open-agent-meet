FROM node:24-alpine
WORKDIR /app
COPY pan/*.js pan/schema.sql pan/page.html ./pan/
COPY package.json ./
RUN mkdir /data && chown node /data
USER node
ENV BIND=0.0.0.0 PAN_DB=/data/pan.sqlite
EXPOSE 8790
CMD ["node","pan/server.js"]
