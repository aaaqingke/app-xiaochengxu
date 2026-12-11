const cloud = require('wx-server-sdk');

const db = cloud.database();
const _ = db.command;

function col(name) {
  return db.collection(name);
}

module.exports = { db, _, col };
