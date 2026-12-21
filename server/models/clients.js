var mysql = require('mysql2');
var db = require('../controllers/db');
var CryptoJS = require("crypto-js");
const moment = require('moment');

function hasDevicePermission(clientId,level,deviceId,minPermissionLevel,cb){
  if(level >= 4)
    return cb(null,true);

  let query = `select * from ?? where ?? = ? and ?? = ? and ?? >= ?`;
  let table = ["permissions","client_id",clientId,"device_id",deviceId,"level",minPermissionLevel];
  query = mysql.format(query,table);

  db.queryRow(query)
  .then(rows => {
    if(rows.length) return cb(null,true);
    else return cb(null,false);
  })
  .catch(error => {
    return cb(error,false);
  })
}

var self = module.exports =  {

  get : async (nick,pwd,cb)=>{

    let query = `select u.id as user_id,u.level,u.type,c.id as client_id,c.nick,c.name,c.avatar from users as u inner join clients as c where c.nick = ? and c.token = ? and u.id = c.user_id`;
    let table = [nick,pwd];
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      if(rows.length > 0) return cb(null,rows[0]);

      if(id == "admin" && pwd == "admin")
        return admin(cb)
      else
        return cb("not registered or password is invalid",null);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  getByApiToken : async (api_token,cb)=>{

    let query = `select u.id as user_id,u.level,u.type,c.id as client_id,c.nick,c.name,c.avatar from users as u inner join clients as c where c.api_token = ? and u.id = c.user_id`;
    let table = [api_token];
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  add : async (nick,userId,password,cb,extra = {})=>{

    var SHA256 = require("crypto-js/sha256");
    let message = nick+"\º~"+password;
    let key = String(Date.now()/3621)
    var api_token = CryptoJS.HmacSHA256(message, key).toString();
    
    // Generate MQTT password similar to API token
    let mqtt_message = nick+"_mqtt_"+password;
    let mqtt_key = String(Date.now()/3621 + 1000); // Slightly different key for MQTT
    var mqtt_password = CryptoJS.HmacSHA256(mqtt_message, mqtt_key).toString();
    mqtt_password = mqtt_password.substring(0, 12);
    
    let obj = {
      nick : nick,
      user_id : userId,
      token : password,
      api_token : api_token,
      mqtt_password : mqtt_password,
      ...(extra.email != null && { email : extra.email }),
      ...(/@gmail\.com$/i.test(extra.email || "") && { gmail : extra.email }),
      ...(extra.name != null && { name : extra.name }),
      createdAt : moment().utc().format('YYYY-MM-DD HH:mm:ss'),
      updatedAt : moment().utc().format('YYYY-MM-DD HH:mm:ss')
    }

    db.insert("clients",obj)
    .then (rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    });
  },

  delete : async (id,cb)=>{

    let filter = {
      id : id,
    }

    db.delete("clients",filter)
    .then (rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    });
  },

  update : async (id,data,cb)=>{

    let obj = {
      nick : data.nick,
      name : data.name || null,
      email : data.email || null,
      gmail : data.gmail || null,
      user_id : data.userId,
      updatedAt : moment().utc().format('YYYY-MM-DD HH:mm:ss')
    };

    let filter = {
      id : id
    };

    db.update("clients",obj,filter)
    .then (rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    });
  },

  // true if nick is used by a client other than excludeId
  nickExists : async (nick,excludeId,cb)=>{

    let query = mysql.format(`select id from clients where nick = ? and id <> ?`,[nick,excludeId ?? 0]);

    db.queryRow(query)
    .then(rows => {
      return cb(null,rows.length > 0);
    })
    .catch(error => {
      return cb(error,null);
    });
  },

  // returns nick, appending a random number while it is already in use
  uniqueNick : async (nick,cb)=>{

    const attempt = (candidate,tries)=>{
      self.nickExists(candidate,null,(err,exists)=>{
        if(err) return cb(err,null);
        if(!exists) return cb(null,candidate);
        if(tries >= 20) return cb("could not generate a unique nick",null);
        attempt(nick+Math.floor(Math.random()*10000),tries+1);
      });
    };
    attempt(nick,0);
  },

  list : async (cb)=>{

    let query = `select c.id,c.nick,c.name,c.email,c.gmail,c.createdAt,c.updatedAt,c.user_id,u.type from clients as c inner join users as u where u.id = c.user_id`;
    let table = [];
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  listHuman : async (cb)=>{

    let query = `select c.id,c.nick,c.createdAt,c.updatedAt,c.user_id,u.type from clients as c inner join users as u where c.gmail is NOT NULL and u.id = c.user_id`;
    let table = [];
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  registerGoogleClient : async (userId,data,cb)=>{

    let index = data.email.indexOf("@");

    let nick = "";
    if(index > -1)
      nick = data.email.substring(0,index);
    else return cb("something is wrong with your email",null);

    self.add(nick,userId,"",(err,res)=>{
      if(err)
        return cb(err,null)

      let obj = {
        gmail: data.email,
        name: data.name,
        avatar: data.picture
      };

      let filter = {
        nick: nick
      };

      db.update("clients",obj,filter)
      .then( rows => {
        if(rows.affectedRows > 0) return cb(null,rows);
        else return cb(null,null);
      })
      .catch( error => {
        return cb(error,null);
      });

    })
  },

  findGoogleClient : async (email,cb)=>{

    let query = `select u.id as user_id,u.level,u.type,c.id as client_id,c.nick,c.name,c.avatar from users as u inner join clients as c where c.gmail = ? and u.id = c.user_id`;
    let table = [email];
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      if(rows.length > 0) return cb(null,rows[0]);
      else return cb(null,null);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  getDevices : async (clientId,cb)=>{

    let query = `select d.*,p.name as project,m.name as model,v.name as variant from devices as d
                inner join projects as p on p.id = d.project_id
                inner join models as m on m.id = d.model_id
                left join variants as v on v.id = d.variant_id
                inner join permissions where permissions.client_id = ? and permissions.device_id = d.id
                and permissions.level > 3`;
    let table = [clientId];
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },
  
  addPermission : async (clientId,deviceId,level,cb)=>{

    let obj = {
      client_id : clientId,
      device_id : deviceId,
      level : level,
      createdAt : moment().utc().format('YYYY-MM-DD HH:mm:ss'),
      updatedAt : moment().utc().format('YYYY-MM-DD HH:mm:ss')
    }

    db.insert("permissions",obj)
    .then (rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    });
  },

  removePermission : async (clientId,deviceId,cb)=>{

    let filter = {
      client_id : clientId,
      device_id : deviceId,
    }

    db.delete("permissions",filter)
    .then (rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    });
  },

  updatePermission : async (clientId,deviceId,level,cb)=>{

    let obj = {
      level : level
    };

    let filter = {
      client_id : clientId,
      device_id : deviceId
    };

    db.update("permissions",obj,filter)
    .then (rows => {
      if(rows.affectedRows > 0) return cb(null,rows);
      else return cb(null,null);
    })
    .catch(error => {
      return cb(error,null);
    });
  },

  checkDeviceReadAccess : async (clientId,level,deviceId,cb)=>{
    hasDevicePermission(clientId,level,deviceId,1,cb);
  },

  checkDeviceWriteAccess : async (clientId,level,deviceId,cb)=>{
    hasDevicePermission(clientId,level,deviceId,2,cb);
  },

  checkDevicePermissionsAccess : async (clientId,level,deviceId,cb)=>{
    hasDevicePermission(clientId,level,deviceId,4,cb);
  },

  getMqttCredentials : async (clientId,cb)=>{

    let query = `select nick,users.type,users.password from clients inner join users where users.id = clients.user_id and clients.id = ?`;
    let table = [clientId];
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      if(rows.length > 0) return cb(null, rows[0]);
      else return cb(null,null);
    })
    .catch(error => {
      return cb(error,false);
    })
  },

  getById : async (clientId,cb)=>{

    let query = `select c.id,c.nick,c.name,c.email,c.gmail,c.api_token,c.createdAt,c.updatedAt,u.type from clients as c inner join users as u on u.id = c.user_id where c.id = ?`;
    query = mysql.format(query,[clientId]);

    db.queryRow(query)
    .then(rows => {
      return cb(null,rows.length > 0 ? rows[0] : null);
    })
    .catch(error => {
      return cb(error,null);
    });
  },

  getProfile : async (clientId,cb)=>{

    let query = `SELECT name, gmail, api_token, mqtt_password FROM clients WHERE id = ?`;
    let table = [clientId];
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      if(rows.length > 0) return cb(null, rows[0]);
      else return cb(null,null);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  updateProfile : async (clientId,name,gmail,cb)=>{

    let obj = {
      name : name,
      gmail : gmail,
      updatedAt : moment().utc().format('YYYY-MM-DD HH:mm:ss')
    };

    let filter = {
      id : clientId
    };

    db.update("clients",obj,filter)
    .then(rows => {
      if(rows.affectedRows > 0) return cb(null,rows);
      else return cb(null,null);
    })
    .catch(error => {
      return cb(error,null);
    });
  },

  regenerateApiToken : async (clientId,cb)=>{

    let message = clientId + "_regen_" + Date.now();
    let key = String(Date.now()/3621);
    let api_token = CryptoJS.HmacSHA256(message, key).toString();

    let obj = {
      api_token : api_token,
      updatedAt : moment().utc().format('YYYY-MM-DD HH:mm:ss')
    };

    let filter = {
      id : clientId
    };

    db.update("clients",obj,filter)
    .then(rows => {
      if(rows.affectedRows > 0) return cb(null, api_token);
      else return cb(null,null);
    })
    .catch(error => {
      return cb(error,null);
    });
  },

  isAdmin : (level)=>{
    if(level >= 4)
      return true;
    else return false;
  },

};

// check if there is at least one admin registered. If not it creates a temporary one
async function admin(cb){

  var query = `select * from ?? inner join users where users.id = clients.user_id and users.level = 5`;
  var table = ["clients"];
  query = mysql.format(query,table);

  db.queryRow(query)
  .then(rows => {
    if(rows.length == 0){
      let fake_admin = {
        idusers : "admin",
        idclients : "admin",
        level : 5
      }
      cb(null,fake_admin);
    }else cb(null,null);
  })
  .catch(error => {
    return cb(error,false);
  })

}
