var mysql = require('mysql2');
var db = require('../controllers/db');
var firmwares = require('./firmwares');
var Project = require('./projects');
var Model = require('./models');
const crypto = require('crypto');

const semver = require('semver');
const moment = require('moment');
const MAX_FOTA_ATTEMPTS = 3;

var self = module.exports =  {

  getId : async(uid,cb)=>{

    let query = `select id from devices where uid = ?`;
    let table = [uid]
    query = mysql.format(query,table);
    db.queryRow(query)
    .then(rows => {
      if(rows?.length > 0)
        return cb(null,rows[0]);
      else return cb(null,null);
    })
    .catch(error => {
      return cb(error);
    })
  },

  getById : async (deviceId)=>{
    return new Promise( (resolve,reject)=>{

      let query = `select * from devices where id = ?`;
      let table = [deviceId]
      query = mysql.format(query,table);
      db.queryRow(query)
      .then(rows => {
        if(rows?.length > 0)
          resolve(rows[0]);
        else resolve(null);
      })
      .catch(error => {
        reject(error);
      })
    })
  },

  getPreSharedKey : async (deviceId,cb)=>{

    let query = `select psk from devices where id = ?`;
    let table = [deviceId]
    query = mysql.format(query,table);
    db.queryRow(query)
    .then(rows => {
      if(rows?.length > 0)
        return cb(null,rows[0]);
      else return cb(null,null);
    })
    .catch(error => {
      return cb(error);
    })
  },

  // lwm2m
  getObservations : async (deviceId,cb)=>{

    let query = `select id, device_id, objectId, objectInstanceId, resourceId, observing, observationTkn from lwm2m where device_id = ? and observing = true`;
    let table = [deviceId]
    
    query = mysql.format(query,table);
    
    db.queryRow(query)
    .then(rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  // lwm2m
  getObservationStatus : async (deviceId,data,cb)=>{

    let query = `select id, observing, observationTkn from lwm2m where device_id = ? and objectId = ? and objectInstanceId = ? and resourceId = ?`;
    let table = [deviceId, data.objectId, data.objectInstanceId, data.resourceId]
    
    query = mysql.format(query,table);
    
    db.queryRow(query)
    .then(rows => {
      if(rows?.length > 0)
        return cb(null,rows[0]);
      else
        return cb(null,null);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  // lwm2m
  updateObservationStatus : async (deviceId,data,cb)=>{

    let obj = {
      observing : data.observing,
      observationTkn : data.token,
      updatedAt : moment().utc().format('YYYY-MM-DD HH:mm:ss')
    };

    let filter = {
      device_id: deviceId,
      objectId: data.objectId,
      objectInstanceId: data.objectInstanceId,
      resourceId: data.resourceId,
    };

    db.update("lwm2m",obj,filter)
    .then (rows => {
      if(rows?.length > 0)
        return cb(null,rows[0]);
      else
        return cb(null,null);
    })
    .catch(error => {
      return cb(error,null);
    });
  },

  addClientPermission : async (deviceId,clientId,level,cb)=>{

    let obj = {
      client_id : clientId,
      device_id : deviceId,
      level : level,
      createdAt : moment().utc().format('YYYY-MM-DD HH:mm:ss'),
      updatedAt : moment().utc().format('YYYY-MM-DD HH:mm:ss')
    }

    db.insert("permissions",obj)
    .then (rows => {
      if(rows?.length > 0)
        return cb(null,rows[0]);
      else
        return cb(null,null);
    })
    .catch(error => {
      return cb(error,null);
    });
  },

  deleteClientPermission : async (deviceId,clientId,cb)=>{

    let filter = {
      device_id : deviceId,
      client_id : clientId,
    }

    db.delete("permissions",filter)
    .then (rows => {

      let filter = {
        device_id : deviceId
      }
      db.delete("devices",filter)
      .then (rows => {
        return cb(null,rows);
      })
      .catch(error => {
        return cb(error,null);
      });

    })
    .catch(error => {
      return cb(error,null);
    });
  },

  updateClientPermission : async (deviceId,clientId,level,cb)=>{

    let obj = {
      level : level,
      token : password,
      updatedAt : moment().utc().format('YYYY-MM-DD HH:mm:ss')
    };

    let filter = {
      device_id : deviceId,
      client_id : clientId
    };

    db.update("permissions",obj,filter)
    .then (rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    });
  },

  // front end
  // list all devices matching modelId which client as access
  list : async (modelId, clientId, cb)=>{
    
    let query = `select d.*,p.name as project,m.name as model,v.name as variant from devices as d
                inner join projects as p on p.id = d.project_id
                inner join models as m on m.id = d.model_id
                left join variants as v on v.id = d.variant_id`;
    let table = [];

    if(clientId != null)
      query += " inner join modelPermissions as mp on mp.model_id = m.id"

    if(modelId != null){
      query += " where m.id = ?"
      table.push(modelId);
    }
    
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  // list all devices matching modelId and updated after updatedAt
  listSynch : async (modelId, updatedAt, cb)=>{
    
    let query = `select d.*,p.name as project,m.name as model from devices as d
                inner join projects as p on p.id = d.project_id
                inner join models as m on m.id = d.model_id`;
    let table = [];

    if(modelId != null){
      query += " where m.id = ?"
      table.push(modelId);
    }
    if(updatedAt != null){
      query += " and d.updatedAt > ?";
      table.push(updatedAt);
    }
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

    // list all devices permissions matching modelId and updated after updatedAt 
  permissionsSynch : async (updatedAt, cb)=>{
    
    let query = `select * from permissions where level > 3`;
    let table = [];

    if(updatedAt != null){
      query += " and updatedAt > ?";
      table.push(updatedAt);
    }
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  // !! list associated devices - deprecated
  listAssociated : async (clientId,cb)=>{

    let query = `select d.*,p.name as project,m.name as model from devices as d
                inner join projects as p on p.id = d.project_id
                inner join models as m on m.id = d.model_id
                inner join permissions where permissions.client_id = ? and permissions.device_id = d.id`;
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

  // front end
  // list all devices matching modelId
  listByModel : async (modelId, cb)=>{
    
    if(!modelId){
      return cb(null,null);
    }

    let query = `select * from devices where model_id = ?`;
    let table = [modelId];
    
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  getProject : async (deviceId) =>{

    return new Promise( (resolve,reject)=>{

      let query = `select p.name from devices as d inner join projects as p on d.project_id = p.id and d.id = ?`;
      let table = [deviceId]
      query = mysql.format(query,table);
      db.queryRow(query)
      .then(rows => {
        if(rows?.length > 0)
          resolve(rows[0].name);
        else resolve(null);
      })
      .catch(error => {
        reject(error);
      })
    })
  },

  getModel : async (deviceId) =>{

    return new Promise( (resolve,reject)=>{

      let query = `select m.name from devices as d inner join models as m on d.model_id = m.id and d.id = ?`;
      let table = [deviceId]
      query = mysql.format(query,table);
      db.queryRow(query)
      .then(rows => {
        if(rows?.length > 0)
          resolve(rows[0].name);
        else resolve(null);
      })
      .catch(error => {
        reject(error);
      })
    })
  },

  getUID: async (deviceId) =>{
    return new Promise( (resolve,reject)=>{
      let query = `select uid from devices where id = ?`;
      let table = [deviceId]
      query = mysql.format(query,table);
      db.queryRow(query)
      .then(rows => {
        if(rows?.length > 0)
          resolve(rows[0].uid);
        else resolve(null);
      })
      .catch(error => {
        reject(error);
      })
    })
  },

  // deprecated
  getModelTable : async (model) =>{

    return reject("models table were deprecated");

    return new Promise( (resolve,reject)=>{

      let query = `select model_table from models where name = ?`;
      let table = [model]
      query = mysql.format(query,table);
      db.queryRow(query)
      .then(rows => {
        if(rows?.length > 0)
          resolve(rows[0].model_table);
        else resolve(null);
      })
      .catch(error => {
        reject(error);
      })
    })
  },

  // deprecated
  getModelTableById : async (modelId) =>{

    return reject("models table were deprecated");

    return new Promise( (resolve,reject)=>{

      let query = `select model_table from models where id = ?`;
      let table = [modelId]
      query = mysql.format(query,table);
      db.queryRow(query)
      .then(rows => {
        if(rows?.length > 0)
          resolve(rows[0].model_table);
        else resolve(null);
      })
      .catch(error => {
        reject(error);
      })
    })
  },

  // work on it
  getProjectLogsTable : async (project) =>{

    return new Promise( (resolve,reject)=>{

      let query = `select logs_table from projects where name = ?`;
      let table = [project]
      query = mysql.format(query,table);
      db.queryRow(query)
      .then(rows => {
        if(rows?.length > 0)
          resolve(rows[0].logs_table);
        else resolve(null);
      })
      .catch(error => {
        reject(error);
      })
    })
  },

  // no model logs table available, check logs_sensor
  getModelLogsTable : async (model) =>{

    return new Promise( (resolve,reject)=>{

      return resolve("logs_sensor");
      /*
      let query = `select logs_table from models where name = ?`;
      let table = [model]
      query = mysql.format(query,table);
      db.queryRow(query)
      .then(rows => {
        if(rows?.length > 0)
          resolve(rows[0].logs_table);
        else resolve(null);
      })
      .catch(error => {
        reject(error);
      })
      */
    })
  },

  getInfo : async (deviceId,cb)=>{

    let data = {};

    let project = await self.getProject(deviceId);
    if(project == null)
      return cb(`no project found for deviceId ${deviceId}`,null);

    let model = await self.getModel(deviceId);
    if(model == null)
      return cb(null,null);

    data["project_name"] = project;
    data["model_name"] = model;
    data["variant_name"] = "";

    /*
    let query = `SELECT d.uid as uid, d.status as status, d.model_id as model_id,d.tech as tech,
    d.version as version, d.app_version as app_version, d.accept_release as build_release, 
    d.local_settings, d.remote_settings, p.* FROM ?? 
    as p left join devices as d on d.id = p.device_id 
    where d.id = ?;`
    */

    try{

      let query = `SELECT * FROM ?? where id = ?;`
      let table = ["devices",deviceId]
      query = mysql.format(query,table);
      let res = await db.queryRow(query)
      if(res != null && res.length > 0)
        data['device'] = res[0];

      if(data['device']?.variant_id){
        query = `SELECT name FROM ?? where id = ?;`
        table = ["variants",data['device'].variant_id]
        query = mysql.format(query,table);
        res = await db.queryRow(query);
        if(res != null && res.length > 0){
          data["variant_name"] = res[0].name;
        }
      }

      query = `SELECT * FROM ?? where device_id = ?;`
      table = [project,deviceId]
      query = mysql.format(query,table);
      res = await db.queryRow(query);
      if(res != null && res.length > 0){
        data["project"] = res[0];
      }
      /*
      query = `SELECT * FROM ?? where device_id = ?;`
      table = [model,deviceId]
      query = mysql.format(query,table);
      res = await db.queryRow(query);
      if(res != null && res.length > 0){
        data["model"] = res[0];
      }
      */
      query = `SELECT * FROM ?? where name = ?;`
      table = ["models",model]
      query = mysql.format(query,table);
      res = await db.queryRow(query);
      if(res != null && res.length > 0){
        data["modelFeat"] = res[0];
      }

      query = `SELECT * FROM ?? where device_id = ?;`
      table = ["fw",deviceId]
      query = mysql.format(query,table);
      res = await db.queryRow(query);
      if(res != null && res.length > 0){
        data["fw"] = res[0];
      }

      if(data['device']?.associatedDevice){
        query = `SELECT * FROM ?? where id = ?;`
        table = ["devices",data['device']?.associatedDevice]
        query = mysql.format(query,table);
        res = await db.queryRow(query);
        if(res != null && res.length > 0){
          data["associated"] = res[0];
          
          /* deprecated
          let subModel = await self.getModel(data['device']?.associatedDevice);
          if(subModel){
            query = `SELECT * FROM ?? where device_id = ?;`
            table = [subModel,data['device']?.associatedDevice]
            query = mysql.format(query,table);
            res = await db.queryRow(query);
            if(res != null && res.length > 0){
              data["associated"][subModel] = res[0];
            }          
          }
          */
        }

      }
      
    }catch(error){
      return cb(error,null);
    }

    return cb(null,data);
  },

  getInfo2 : async (deviceId,cb)=>{

    let data = {};

    let project = await self.getProject(deviceId);
    if(project == null)
      return cb(`no project found for deviceId ${deviceId}`,null);

    let model = await self.getModel(deviceId);
    if(model == null)
      return cb(null,null);

    data["project_name"] = project;
    data["model_name"] = model;
    data["variant_name"] = "";

    try{

      let query = `SELECT * FROM ?? where id = ?;`
      let table = ["devices",deviceId]
      query = mysql.format(query,table);
      let res = await db.queryRow(query)
      if(res != null && res.length > 0){
        data['device'] = res[0];
      }

      if(data['device']?.variant_id){
        query = `SELECT name FROM ?? where id = ?;`
        table = ["variants",data['device'].variant_id]
        query = mysql.format(query,table);
        res = await db.queryRow(query);
        if(res != null && res.length > 0){
          data["variant_name"] = res[0].name;
        }
      }
    
      query = `SELECT name,value,updatedAt,remoteUnixTs FROM ?? where device_id = ?;`
      table = ["sensors",deviceId]
      query = mysql.format(query,table);
      res = await db.queryRow(query);
      if(res != null && res.length > 0){
        data["device"]["sensors"] = res;
      }

      if(data['device']?.associatedDevice){
        query = `SELECT * FROM ?? where id = ?;`
        table = ["devices",data['device'].associatedDevice]
        query = mysql.format(query,table);
        let res = await db.queryRow(query)
        if(res != null && res.length > 0){
          data['associated'] = res[0];
        }

        query = `SELECT name,value,updatedAt,remoteUnixTs FROM ?? where device_id = ?;`
        table = ["sensors",data['device']?.associatedDevice]
        query = mysql.format(query,table);
        res = await db.queryRow(query);
        if(res != null && res.length > 0){
          data["associated"]["sensors"] = res;
        }

      }
      
    }catch(error){
      return cb(error,null);
    }

    return cb(null,data);
  },

  // work on this logs!! isn't it duplicated with sensors? Do we need it?
  getLogs : async (deviceId,sensor,cb)=>{

    let table = [];
    let query = "";

    if (sensor != null) {
      query = `SELECT ??,createdAt FROM ?? WHERE device_id = ? `;
      table.push(sensor);
    } else {
      query = `SELECT * FROM ?? WHERE device_id = ? `;
    }

    table.push("logs_devices");
    table.push(deviceId);
    if(sensor != null){
      query += `and ?? IS NOT NULL `
      table.push(sensor);
    }
    query += `ORDER BY createdAt DESC LIMIT 20;`

    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      if(rows.length == 0 ){
        return cb(null,null);
      }

      return cb(null,rows);
    })
    .catch(error => {
      console.error(error)
      return cb(error,null);
    })
  },

  getProjectInfo : async (deviceId,cb)=>{

    let project = await self.getProject(deviceId);
    if(project == null)
      return cb(`no project found for deviceId ${deviceId}`,null);

    let model = await self.getModel(deviceId);
    if(model == null)
      return cb(`no model found for deviceId ${deviceId}`,null);

    let query = `SELECT d.uid as uid, d.status as status, d.model_id as model_id,d.tech as tech,p.* FROM devices as d left join ?? as p on d.id = p.device_id where d.id = ?;`
    let table = [project,deviceId]
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      if(rows.length == 0 ){
        return cb(null,null);
      }

      rows[0]["project"] = project;
      rows[0]["model"] = model;

      return cb(null,rows[0]);
    })
    .catch(error => {
      console.error(error)
      return cb(error,null);
    })
  },

  // deprecated
  getProjectLogs : async (deviceId,sensor,cb)=>{

    return cb("deprecated, project has no logs",null);

    let project = await self.getProject(deviceId);
    if(project == null)
      return cb(`no project found for deviceId ${deviceId}`,null);

    let model = await self.getModel(deviceId);
    if(model == null)
      return cb(null,null);

    let table = [];
    let query = `SELECT ??,createdAt FROM ?? where device_id = ? `
    if(sensor != null)
      table.push(sensor)
    else 
      table.push("*");
    table.push("logs_"+project);
    table.push(deviceId);
    if(sensor != null){
      query += `and ?? IS NOT NULL `
      table.push(sensor);
    }
    query += `ORDER BY createdAt DESC LIMIT 20;`

    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      if(rows.length == 0 ){
        return cb(null,null);
      }

      return cb(null,rows);
    })
    .catch(error => {
      console.error(error)
      return cb(error,null);
    })
  },

  // deprecated - stop using it (any record on this table should be mapped on table sensors)
  getFwInfo : async (deviceId,cb)=>{

    let project = await self.getProject(deviceId);
    if(project == null)
      return cb(`no project found for deviceId ${deviceId}`,null);

    let model = await self.getModel(deviceId);
    if(model == null)
      return cb(null,null);

    let query = `Select * from ?? where device_id = ?;`
    let table = ["fw",deviceId]
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      if(rows.length == 0 ){
        return cb(null,null);
      }

      return cb(null,rows[0]);
    })
    .catch(error => {
      console.error(error)
      return cb(error,null);
    })
  },

  // deprecated - stop using it (any record on this table should be mapped on table sensors)
  getFwLogs : async (deviceId,sensor,cb)=>{

    let project = await self.getProject(deviceId);
    if(project == null)
      return cb(`no project found for deviceId ${deviceId}`,null);

    let model = await self.getModel(deviceId);
    if(model == null)
      return cb(null,null);

    let table = [];
    let query = "";

    if (sensor != null) {
      query = `SELECT ??,createdAt FROM ?? WHERE device_id = ? `;
      table.push(sensor);
    } else {
      query = `SELECT * FROM ?? WHERE device_id = ? `;
    }

    table.push("logs_fw");
    table.push(deviceId);
    if(sensor != null){
      query += `and ?? IS NOT NULL `
      table.push(sensor);
    }
    query += `ORDER BY createdAt DESC LIMIT 20;`

    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      if(rows.length == 0 ){
        return cb(null,null);
      }

      return cb(null,rows);
    })
    .catch(error => {
      console.error(error)
      return cb(error,null);
    })
  },

  getFotaLogs : async (deviceId,cb)=>{
    let query = `SELECT * FROM ?? WHERE device_id = ? ORDER BY createdAt DESC LIMIT 50;`
    let table = ["logs_fota",deviceId]
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      if(rows.length == 0 ){
        return cb(null,[]);
      }
      return cb(null,rows);
    })
    .catch(error => {
      console.error(error)
      return cb(error,null);
    })
  },

  resetFotaAttempts : async (deviceId,cb)=>{
    try{
      const timestamp = moment().utc().format('YYYY-MM-DD HH:mm:ss');
      const rows = await db.update("fota",{nAttempts: 0, updatedAt: timestamp},{device_id: deviceId});
      return cb(null,rows);
    }catch(error){
      return cb(error,null);
    }
  },
  
  // get sensors list
  getSensors : async (deviceId,cb)=>{

    let query = `SELECT * FROM ?? where device_id = ?`;
    let table = ["sensors",deviceId];
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      if(rows.length == 0)
        return cb(null,null);
      else
        return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  // get all sensors associated to this device
  getSensorsData : async (deviceId,cb)=>{

    let query = `SELECT name,value,updatedAt,remoteUnixTs FROM ?? where device_id = ?`;
    let table = ["sensors",deviceId];
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      if(rows.length == 0)
        return cb(null,null);
      else
        return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  getSensorData : async (deviceId,name,cb)=>{

    let query = `SELECT name,value,updatedAt,remoteUnixTs FROM ?? where device_id = ? and name = ?`;
    let table = ["sensors",deviceId,name];
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      if(rows.length == 0)
        return cb(null,null);
      else
        return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  // get actuators of a device
  getActuators : async (deviceId,cb)=>{

    let query = `SELECT * FROM ?? where device_id = ?`;
    let table = ["actuators",deviceId];
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      if(rows.length == 0)
        return cb(null,null);
      else
        return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  // returns sensors from this and associated device
  getSensorInfo : async (deviceId,cb)=>{

    let device = null;
    let data = {};

    try{

      let query = `SELECT * FROM ?? where id = ?;`
      let table = ["devices",deviceId]
      query = mysql.format(query,table);
      let res = await db.queryRow(query)
      if(res != null && res.length > 0)
        device = res[0];
      else
        return cb("device not found",null);

      if(device?.associatedDevice){
        query = `SELECT name,value,updatedAt,remoteUnixTs FROM ?? where device_id = ?`;
        table = ["sensors",device?.associatedDevice]
        query = mysql.format(query,table);
        res = await db.queryRow(query);
        if(res != null && res.length > 0)
          data["associated"] = res;
      }

      query = `SELECT name,value,updatedAt,remoteUnixTs FROM ?? where device_id = ?`;
      table = ["sensors",deviceId]
      query = mysql.format(query,table);
      res = await db.queryRow(query);
      if(res != null && res.length > 0)
        data["device"] = res;

    }catch(error){
      console.log(error)
      return cb(error,null);
    }

    return cb(null,data);

  },

  getSensorLogs : async (deviceId,sensorId,hours,cb)=>{

    const params = [sensorId,deviceId,hours];

    let query = `
      SELECT value, createdAt, remoteUnixTs
      FROM logs_sensor
      WHERE sensor_id = ?
        AND device_id = ?
    `;

      if(hours)
        query += ` AND createdAt >= (UTC_TIMESTAMP() - INTERVAL ? HOUR)`;
      
      query += ` ORDER BY id DESC LIMIT 200`;
    
    query = mysql.format(query,params);

    db.queryRow(query)
    .then(rows => {
      if(rows.length == 0 ){
        return cb(null,null);
      }

      return cb(null,rows);
    })
    .catch(error => {
      console.error(error)
      return cb(error,null);
    })
  },

  getSensorLogsByName : async (deviceId,ref,hours,cb)=>{


    const params = [ref, deviceId, hours];

    let query = `
      SELECT ls.value,ls.createdAt,ls.remoteUnixTs
      FROM logs_sensor AS ls
      LEFT JOIN sensors AS s ON ls.sensor_id = s.id
      WHERE s.name = ?
        AND ls.device_id = ? `;
      if(hours != null)
        query += `AND ls.createdAt >= (UTC_TIMESTAMP() - INTERVAL ? HOUR) `
      query += `ORDER BY ls.createdAt DESC 
      LIMIT 200
    `;

    query = mysql.format(query, params);

    db.queryRow(query)
    .then(rows => {
      if(rows.length == 0 ){
        return cb(null,null);
      }

      return cb(null,rows);
    })
    .catch(error => {
      console.error(error)
      return cb(error,null);
    })
  },

  getActuatorLogs : async (deviceId,actuatorId,hours,cb)=>{

    const params = [actuatorId,deviceId,hours];

    let query = `
      SELECT value, confirmed, createdAt, updatedAt
      FROM logs_actuators
      WHERE actuator_id = ?
        AND device_id = ?
    `;

      if(hours)
        query += ` AND createdAt >= (UTC_TIMESTAMP() - INTERVAL ? HOUR)`;

      query += ` ORDER BY createdAt DESC LIMIT 200`;

    query = mysql.format(query,params);

    db.queryRow(query)
    .then(rows => {
      if(rows.length == 0 ){
        return cb(null,null);
      }

      return cb(null,rows);
    })
    .catch(error => {
      console.error(error)
      return cb(error,null);
    })
  },

  getActuatorLogsByName : async (deviceId,ref,hours,cb)=>{


    const params = [ref, deviceId, hours];

    let query = `
      SELECT la.value,la.confirmed,la.createdAt,la.updatedAt
      FROM logs_actuators AS la
      INNER JOIN actuators AS a ON la.actuator_id = a.id
      WHERE a.name = ?
        AND la.device_id = ?
        AND la.createdAt >= (UTC_TIMESTAMP() - INTERVAL ? HOUR)
      ORDER BY la.createdAt DESC
      LIMIT 200
    `;

    query = mysql.format(query, params);

    db.queryRow(query)
    .then(rows => {
      if(rows.length == 0 ){
        return cb(null,null);
      }

      return cb(null,rows);
    })
    .catch(error => {
      console.error(error)
      return cb(error,null);
    })
  },

  getModelInfo : async (deviceId,cb)=>{

    let model = await self.getModel(deviceId);
    if(model == null)
      return cb(null,null);

    if(model == "sniffer-gw"){
      model = "sniffer";
    }
    let query = `Select * from ?? where name = ?`;

    let table = ["models",model]
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      if(rows.length == 0 ){
        return cb(null,null);
      }

      return cb(null,rows[0]);
    })
    .catch(error => {
      console.error(error)
      return cb(error,null);
    })
  },

  // deprecated
  getModelLogs : async (deviceId,sensor,cb)=>{
    return cb("deprecated, use sensor logs",null);

    let project = await self.getProject(deviceId);
    if(project == null)
      return cb(`no project found for deviceId ${deviceId}`,null);

    let model = await self.getModel(deviceId);
    if(model == null)
      return cb(null,null);

    if(model == "sniffer-gw"){
      model = "sniffer";
    }

    let table = [];
    let query = "";

    if (sensor != null) {
      query = `SELECT ??,createdAt FROM ?? WHERE device_id = ? `;
      table.push(sensor);
    } else {
      query = `SELECT * FROM ?? WHERE device_id = ? `;
    }

    table.push("logs_"+model);
    table.push(deviceId);
    if(sensor != null){
      query += `and ?? IS NOT NULL `
      table.push(sensor);
    }
    query += `ORDER BY createdAt DESC LIMIT 20;`

    query = mysql.format(query,table);
    db.queryRow(query)
    .then(rows => {
      if(rows.length == 0 ){
        return cb(null,null);
      }
      return cb(null,rows);
    })
    .catch(error => {
      console.error(error)
      return cb(error,null);
    })
  },

  /*
  // get sensor logs of device
  getSensorLogs : async (deviceId,sensor,cb)=>{

    let model = await self.getModel(deviceId);
    let model_table = await self.getModelTable(model);
    let logs_table = await self.getModelLogsTable(model,deviceId);

    if(logs_table == null)
      return cb("No table with logs is associated to the device",null)

    let query = `SELECT * FROM (SELECT value,createdAt FROM ?? WHERE sensor_id = ? and device_id = ? ORDER BY createdAt DESC limit 1000)  AS sub ORDER BY createdAt ASC;`
    let table = [logs_table,sensor,deviceId]
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },
  */

  getLwm2mObjects : async (deviceId,cb)=>{

    let project_name = await self.getProject(deviceId)
    if(project_name != 'lwm2m')
      return cb('Device is not in lwm2m category');

    let query = `SELECT * FROM lwm2m where device_id = ? 
      and objectInstanceId IS NULL and resourceId IS NULL 
      order BY objectId`;
    let table = [deviceId]
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  getLwm2mResources : async (deviceId,objectId,cb)=>{

    let project_name = await self.getProject(deviceId)
    if(project_name != 'lwm2m')
      return cb('Device is not in lwm2m category');

    let query = `SELECT lwm2m.*, templates.tag as template_tag 
                 FROM lwm2m 
                 LEFT JOIN templates ON lwm2m.template_id = templates.id 
                 WHERE lwm2m.device_id = ?`
    let table = [deviceId]
    if(objectId){
      query += ` AND lwm2m.objectId = ?`
      table.push(objectId);
    }

    query += ` ORDER BY lwm2m.objectId, lwm2m.objectInstanceId, lwm2m.resourceId`

    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  // Add a new object - lwm2m
  addObject: async (deviceId, objectId, description, defaultData, observe, readInterval, cb) => {
    let obj = {
      device_id: deviceId,
      objectId: objectId,
      description: JSON.stringify(description),
      defaultData: defaultData ? JSON.stringify(defaultData) : null,
      observe: observe,
      readInterval: readInterval,
      createdAt: moment().utc().format('YYYY-MM-DD HH:mm:ss'),
      updatedAt: moment().utc().format('YYYY-MM-DD HH:mm:ss')
    };

    db.insert("lwm2m", obj)
    .then(rows => {
      return cb(null, rows);
    })
    .catch(error => {
      return cb(error, null);
    });
  },

  // Add a new resource - lwm2m
  addResource: async (deviceId, objectId, objectInstanceId, resourceId, description, defaultData, observe, readInterval, cb) => {
    let obj = {
      device_id: deviceId,
      objectId: objectId,
      objectInstanceId: objectInstanceId,
      resourceId: resourceId,
      description: JSON.stringify(description),
      defaultData: defaultData ? JSON.stringify(defaultData) : null,
      observe: observe,
      readInterval: readInterval,
      createdAt: moment().utc().format('YYYY-MM-DD HH:mm:ss'),
      updatedAt: moment().utc().format('YYYY-MM-DD HH:mm:ss')
    };

    // check if objectId, objectInstanceId and resourceId already exists for device_id
    let query = "Select * from lwm2m where device_id = ? and objectId = ? and objectInstanceId = ? and resourceId = ?";
    let table = [deviceId,objectId,objectInstanceId,resourceId];
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      if(rows?.length > 0){
        return cb("resource already exists",null); 
      }else{
        db.insert("lwm2m", obj)
        .then(rows => {
          console.log(rows)
          return cb(null, rows);
        })
        .catch(error => {
          return cb(error, null);
        });
      }
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  // Update an existing object - lwm2m
  updateEntry: async (entryId, updateData, cb) => {
    let obj = {
      updatedAt: moment().utc().format('YYYY-MM-DD HH:mm:ss')
    };

    // Add fields that are being updated
    if (updateData.description !== undefined) {
      obj.description = JSON.stringify(updateData.description);
    }
    if (updateData.defaultData !== undefined) {
      obj.defaultData = updateData.defaultData ? JSON.stringify(updateData.defaultData) : null;
    }
    if (updateData.observe !== undefined) {
      obj.observe = updateData.observe;
    }
    if (updateData.readInterval !== undefined) {
      obj.readInterval = updateData.readInterval;
    }

    let filter = {
      id: entryId
    };

    db.update("lwm2m", obj, filter)
    .then(rows => {
      return cb(null, rows);
    })
    .catch(error => {
      return cb(error, null);
    });
  },

  // Delete a resource - lwm2m
  deleteEntry: async (entryId, cb) => {
    let filter = {
      id: entryId
    };

    db.delete("lwm2m", filter)
    .then(rows => {
      return cb(null, rows);
    })
    .catch(error => {
      return cb(error, null);
    });
  },

  // MQTT Topics methods
  getMqttTopics : async (deviceId,cb)=>{
    let query = `SELECT * FROM mqtt WHERE device_id = ? ORDER BY topic`
    let table = [deviceId]
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  getMqttLogs : async (deviceId,mqttId,cb)=>{
    let query = `SELECT mqtt_id, device_id, source, action, payload, createdAt FROM logs_mqtt WHERE device_id = ? AND mqtt_id = ? ORDER BY createdAt DESC`
    let table = [deviceId,mqttId]
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  addMqttTopic: async (deviceId, topic, description, defaultData, readInterval, synch, cb) => {
    let obj = {
      device_id: deviceId,
      topic: topic,
      description: JSON.stringify(description),
      defaultData: defaultData ? JSON.stringify(defaultData) : null,
      localData: defaultData ? JSON.stringify(defaultData) : null,
      readInterval: readInterval,
      synch,
      createdAt: moment().utc().format('YYYY-MM-DD HH:mm:ss'),
      updatedAt: moment().utc().format('YYYY-MM-DD HH:mm:ss')
    };

    // check if name already exists for device_id
    let query = "SELECT * FROM mqtt WHERE device_id = ? AND topic = ?";
    let table = [deviceId, topic];
    query = mysql.format(query, table);

    db.queryRow(query)
    .then(rows => {
      if (rows.length > 0) {
        return cb("MQTT topic name already exists for this device", null);
      } else {
        return db.insert("mqtt", obj);
      }
    })
    .then(rows => {
      return cb(null, rows);
    })
    .catch(error => {
      return cb(error, null);
    });
  },

  updateMqttTopic: async (entryId, updateData, cb) => {
    let obj = {
      updatedAt: moment().utc().format('YYYY-MM-DD HH:mm:ss')
    };

    // Add fields that are being updated
    if (updateData.topic !== undefined) {
      obj.topic = updateData.topic;
    }
    if (updateData.description !== undefined) {
      obj.description = JSON.stringify(updateData.description);
    }
    if (updateData.localData !== undefined) {
      obj.localData = updateData.localData ? JSON.stringify(updateData.localData) : null;
    }
    if (updateData.readInterval !== undefined) {
      obj.readInterval = updateData.readInterval;
    }
    if (updateData.synch !== undefined) {
      obj.synch = updateData.synch;
    }

    let filter = {
      id: entryId
    };

    db.update("mqtt", obj, filter)
    .then(rows => {
      return cb(null, rows);
    })
    .catch(error => {
      return cb(error, null);
    });
  },

  deleteMqttTopic: async (entryId, cb) => {
    let filter = {
      id: entryId
    };

    db.delete("mqtt", filter)
    .then(rows => {
      return cb(null, rows);
    })
    .catch(error => {
      return cb(error, null);
    });
  },

  add : async (device,cb)=>{

    const projectId = await Project.getId(device.projectName);
    const modelId = await Model.getId(device.modelName);

    if(!projectId){
      return cb('project not found');
    }
    if(!modelId){
      return cb('model not found');
    }

    const timestamp = moment().utc().format('YYYY-MM-DD HH:mm:ss');
    
    // Convert empty string or undefined template_id to null to avoid MySQL error
    const templateId = device?.templateId || null;

    // Use provided PSK or generate a cryptographically secure random one (9-char alphanumeric)
    let psk = device?.psk || null;
    if (!psk) {
      const pskChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
      const maxUnbiased = 256 - (256 % pskChars.length);
      psk = '';
      let buf = crypto.randomBytes(32);
      let bufPos = 0;
      while (psk.length < 9) {
        if (bufPos >= buf.length) {
          buf = crypto.randomBytes(32);
          bufPos = 0;
        }
        const randomByte = buf[bufPos++];
        if (randomByte < maxUnbiased) {
          psk += pskChars[randomByte % pskChars.length];
        }
      }
    }

    let accept_release = "";
    if($.config?.web?.domain?.includes(".dev."))
      accept_release = "dev";
    else if($.config?.web?.domain?.includes(".staging."))
      accept_release = "staging";
    else
      accept_release = "prod";

    const obj = {
      uid : device.uid,
      name : device?.name,
      project_id : projectId,
      template_id: templateId,
      model_id : modelId,
      variant_id : device?.variant_id || null,
      accept_release : device?.accept_release ? device?.accept_release : accept_release,
      protocol : device.protocol,
      psk : psk,
      createdAt : timestamp,
      updatedAt : timestamp
    }
    
    try {
      const res = await db.insert('devices', obj);

      if(res?.insertId){
        // Add owner permission for the user who created the device
        if(device.clientId){
          try {
            await new Promise((resolve, reject) => {
              self.addClientPermission(res.insertId, device.clientId, 5, (err, permRes) => {
                if(err) {
                  reject(err);
                } else {
                  resolve(permRes);
                }
              });
            });
          } catch(permError) {
            console.error('Error adding owner permission:', permError);
            // Continue with device creation even if permission fails
          }
        }
        
        if(device.projectName === "lwm2m" && templateId){
          try {
            // copy template to lwm2m table
            await self.associateLwm2mTemplateToDevice(res?.insertId,templateId);
          } catch(templateError) {
            console.error('Error associating lwm2m template:', templateError);
          }
        }else if(templateId){
          try {
            // copy template to mqtt table (not lwm2m)
            await self.associateMqttTemplateToDevice(res?.insertId,templateId);
          } catch(templateError) {
            console.error('Error associating mqtt template:', templateError);
          }
        }

        try{
          await self.associateSensorsTemplateToDevice(res?.insertId,modelId);
        } catch(sensorsTemplateError){
          console.error('Error associating sensors template:', sensorsTemplateError);
        }

        return cb(null, { id: res.insertId, uid: device.uid, psk: psk });
      }else{
        return cb('Error adding device', null);
      }
    } catch(error) {
      return cb(error, null);
    }
        
  },

  // hard delete
  delete : async (deviceId,cb)=>{

    
    let project_table = await self.getProject(deviceId);
    let project_logs_table = await self.getProjectLogsTable(project_table);
    

    let device = await self.getById(deviceId); // not used

    let filter = {
      device_id : deviceId,
    }

    try{
      if(project_table != null){
        console.log(`deleting project_table ${project_table}`)
        if( await db.tableExists(project_table)){
          await db.delete(project_table,filter);
        }
      }

      
      if(project_logs_table != null){
        console.log(`deleting project_logs_table ${project_logs_table}`)
        if( await db.tableExists(project_logs_table)){
          await db.delete(project_logs_table,filter);
        }
      }
      
      await db.delete("permissions",filter);

      if(device?.protocol === "MQTT"){
        await db.delete("fw",filter);
        await db.delete("logs_fw",filter);
        await db.delete("sensors",filter);
        await db.delete("logs_sensor",filter);
        await db.delete("actuators",filter);
        await db.delete("logs_actuators",filter);
        await db.delete("mqtt",filter);
        await db.delete("logs_mqtt",filter);
        await db.delete("logs_mqtt_msgs",filter);
        await db.delete("logs_fota",filter);
      }else if(device?.protocol === "LwM2M"){
        await db.delete("lwm2m",filter);
      }
      

    }catch(err){
      console.log("deleting device id: %d",deviceId);
      console.log(err)
      return cb(err,null);
    }

    // this must be executed only after all previous delete calls
    filter = {
      id : deviceId,
    }

    db.delete("devices",filter)
    .then(rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  // soft delete
  softDelete: async(deviceId,cb)=>{

    data = {
      deleted : true
    }

    filter = {
      id : deviceId,
    }

    db.update("devices",data,filter)
    .then(rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  disable: async(deviceId,cb)=>{

    data = {
      disabled : true
    }

    filter = {
      id : deviceId,
    }

    db.update("devices",data,filter)
    .then(rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  // get autorequests of device
  getAutorequests : async (deviceId,cb)=>{

    let project = await self.getProject(deviceId);

    if(project == null)
      return cb(`no project found for deviceId ${deviceId}`,null)

    let query = `select ar from ?? where id = ?`;
    let table = [project,deviceId]
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  // get alarms of device
  getAlarms : async (deviceId,cb)=>{

    let project = await self.getProject(deviceId);
    
    if(project == null)
      return cb(`no project found for deviceId ${deviceId}`,null)

    let query = `select alarms from ?? where id = ?`;
    let table = [project,deviceId]
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  // get jscode of device
  getJSCode : async (deviceId,cb)=>{

    let project = await self.getProject(deviceId);
    
    if(project == null)
      return cb(`no project found for deviceId ${deviceId}`,null)

    let query = `select js_program from ?? where id = ?`;
    let table = [project,deviceId]
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  // get clients with access to this device
  getClientsWithAccess : async (deviceId,cb)=>{

    var query = `select permissions.client_id as id,level,nick from permissions \
    inner join devices on permissions.device_id = devices.id \
    inner join clients on permissions.client_id = clients.id \
    where permissions.device_id = ?  `;

    var table = [deviceId]
    query = mysql.format(query,table);

    db.queryRow(query)
    .then(rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    })
  },

  updateDeviceRelease : async (deviceId,release,cb)=>{

    let obj = {
      accept_release : release,
      updatedAt : moment().utc().format('YYYY-MM-DD HH:mm:ss')
    };

    let filter = {
      id : Number(deviceId)
    };

    db.update("devices",obj,filter)
    .then (rows => {
      return cb(null,rows);
    })
    .catch(error => {
      console.error(error)
      return cb(error,null);
    });
  },

  updateDeviceSettings : async (deviceId,settings,cb)=>{

    let project = await self.getProject(deviceId);

    if(project == null)
      return cb(`no project found for deviceId ${deviceId}`,null)

    let obj = {
      settings : settings,
      updatedAt : moment().utc().format('YYYY-MM-DD HH:mm:ss')
    };

    let filter = {
      device_id : deviceId
    };

    db.update(project,obj,filter)
    .then (rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    });
  },

  updateDeviceProjectField : async (deviceId,field,data,cb)=>{

    let project = await self.getProject(deviceId);

    if(project == null)
      return cb(`no project found for deviceId ${deviceId}`,null)

    let obj = {
      updatedAt : moment().utc().format('YYYY-MM-DD HH:mm:ss')
    };
    obj[field] = data;

    let filter = {
      device_id : deviceId
    };

    db.update(project,obj,filter)
    .then (rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    });
  },

  updateDeviceField : async (deviceId,field,data,cb)=>{

    let obj = {
      updatedAt : moment().utc().format('YYYY-MM-DD HH:mm:ss')
    };
    obj[field] = data;

    let filter = {
      id : deviceId
    };

    db.update("devices",obj,filter)
    .then (async rows => {
      return cb(null,rows);
    })
    .catch(error => {
      return cb(error,null);
    });
  },

  triggerFota : async(deviceId,version,app_version,cb,firmwareId)=>{

    let device = null;
    try{
      device = await self.getById(deviceId);      
    }catch(error){
      return cb(error,null);
    }
    if(!device) return cb("device not found",null);
    
    try{
      let query = `SELECT value FROM ?? WHERE device_id = ? AND name = ? LIMIT 1;`
      let table = ["sensors",deviceId,"status"];
      query = mysql.format(query,table);
      const statusRows = await db.queryRow(query);
      const status = statusRows?.[0]?.value;
      if(typeof status === "string" && status.toLowerCase() === "offline"){
        return cb("device is offline",null);
      }
    }catch(error){
      return cb(error,null);
    }

    try{
      let query = `SELECT nAttempts FROM ?? WHERE device_id = ? ORDER BY updatedAt DESC LIMIT 1;`
      let table = ["fota",deviceId];
      query = mysql.format(query,table);
      const attemptsRows = await db.queryRow(query);
      const attempts = Number(attemptsRows?.[0]?.nAttempts || 0);
      if(attempts >= MAX_FOTA_ATTEMPTS){
        return cb(`max fota attempts reached (${MAX_FOTA_ATTEMPTS}). Please reset attempts before retrying.`,null);
      }
    }catch(error){
      return cb(error,null);
    }

    let lVersion = null;
    let lAppVersion = null;
    let firmware = null;
    try{
      if(firmwareId != null){
        const rows = await db.queryRow(mysql.format(
          'SELECT * FROM firmwares WHERE id = ? AND model_id = ? AND variant_id <=> ?',
          [firmwareId, device.model_id, device.variant_id]));
        if(!rows.length) return cb("firmware does not match device model and variant",null);
        lVersion = lAppVersion = rows[0];
        if(rows[0].version !== device.version || rows[0].app_version !== device.app_version)
          firmware = rows[0];
      }else{
        lVersion = await firmwares.getLatestVersion(device.model_id, device.accept_release, device.variant_id);
        lAppVersion = await firmwares.getLatestAppVersion(device.model_id, device.accept_release, device.variant_id);
      }
    }catch(error){
      return cb(error,null);
    }

    if(firmwareId == null && lAppVersion?.app_version && lAppVersion?.app_version !== device.app_version){
      firmware = lAppVersion;
    }else if(firmwareId == null && lVersion?.version && lVersion.version !== device.version){
      firmware = lVersion;
    }

    if(firmware){

      console.log(`update fw to: ${firmware.filename}`);

      let topic = "";

      try{
        const modelName = await self.getModel(deviceId);
        if(modelName == "sniffer") // this is temporary..
          topic = "fota/update/set";
        else
          topic = "fw/fota/update/set"; // topic should be always this one !!

        // for now just supports links to http servers..
        let link = `${$.config?.web?.protocol}${$.config?.web?.domain}${$.config?.web?.fw_path}${firmware?.filename}/download?token=${firmware?.token}`;
        const payload = JSON.stringify({url: link});

        const timestamp = moment().utc().format('YYYY-MM-DD HH:mm:ss');
        let obj = {
          device_id : device.id,
          model_id : device.model_id,
          local_version : device.version,
          local_app_version : device.app_version,
          target_version : lVersion?.version,
          target_app_version : lAppVersion?.app_version,
          target_file : firmware.filename,
          nAttempt : device.nAttempts,
          createdAt : timestamp,
          updatedAt : timestamp
        }
        await db.insert("logs_fota",obj);

        await self.sendMqttMessage(deviceId,topic,payload,1,false,(err)=>{
          if(err) return cb(err,null);
          return cb(null, `updating fw to ${firmware.filename}`)
        })
      }catch(error){
        return cb(error,null);
      }

    }else{
      return cb(null, `no new version available`);
    }

  },

  sendMqttMessageChunked : async (deviceId,topic,payload,qos,retain,cb,timeout)=>{

    let projectName = await self.getProject(deviceId);

    if(projectName == null)
      return cb(`no project found for deviceId ${deviceId}`,null)

    let uid = await self.getUID(deviceId);
    if(uid == null)
      return cb(`no uid found for deviceId ${deviceId}`,null)

    const modelName = await self.getModel(deviceId);

    let mqtt_prefix = "";

    if(modelName == "sniffer"){

      let device = null;
      try{
        device = await self.getById(deviceId);      
      }catch(error){
        return cb(error,null);
      }
    
      const associatedUID = await self.getUID(device.associatedDevice);
      const associatedProjectName = await self.getProject(device.associatedDevice);

      if(associatedProjectName == null)
        return cb(`no project found for deviceId ${deviceId}`,null)

      mqtt_prefix = `${associatedProjectName}/${associatedUID}`;

      associatedDevice = await self.getById(device.associatedDevice);
      if (semver.gt(associatedDevice?.app_version, "1.0.5"))
        mqtt_prefix += `/app/sniffer/${uid}`;
      else
        mqtt_prefix += `/app/sniffer`;
    }
    else{
      mqtt_prefix = `${projectName}/${uid}`;
    }

    let publishTopic = `${mqtt_prefix}/${topic}`;

    let responseTopic;
    if(publishTopic.endsWith("get")){
      // response comes without "get"
      rcvTopic = publishTopic.split('/');
      responseTopic = rcvTopic.slice(0,-1).join('/');
    }else if(publishTopic.endsWith("set")){
      responseTopic = publishTopic;
    }

    try{
      let res = await publishAndWaitForChunkedResponse(publishTopic, payload, responseTopic, qos, retain, timeout);
      return cb(null,res);
    }catch(error){
      return cb(error,null);
    }

  },

  sendMqttMessage : async (deviceId,topic,payload,qos,retain,cb)=>{

    let projectName = await self.getProject(deviceId);

    if(projectName == null)
      return cb(`no project found for deviceId ${deviceId}`,null)

    let uid = await self.getUID(deviceId);
    if(uid == null)
      return cb(`no uid found for deviceId ${deviceId}`,null)
    
    const modelName = await self.getModel(deviceId);
    
    let mqtt_prefix = "";

    // !! A different way should thought to trigger message through a different device
    if(modelName == "sniffer"){

      let device = null;
      try{
        device = await self.getById(deviceId);      
      }catch(error){
        return cb(error,null);
      }

      const associatedUID = await self.getUID(device.associatedDevice);
      const associatedProjectName = await self.getProject(device.associatedDevice);

      if(associatedProjectName == null)
        return cb(`no project found for deviceId ${deviceId}`,null)

      mqtt_prefix = `${associatedProjectName}/${associatedUID}`;

      associatedDevice = await self.getById(device.associatedDevice);
      if (semver.gt(associatedDevice?.app_version, "1.0.5"))
        mqtt_prefix += `/app/sniffer/${uid}`;
      else
        mqtt_prefix += `/app/sniffer`;
    }
    else{
      mqtt_prefix = `${projectName}/${uid}`;
    }

    let publishTopic = `${mqtt_prefix}/${topic}`;

    if(publishTopic.endsWith("get")){
      // response comes without "get"
      rcvTopic = publishTopic.split('/');
      responseTopic = rcvTopic.slice(0,-1).join('/');
    }else if(publishTopic.endsWith("set")){
      // check for unpublish topic
      responseTopic = publishTopic;
    }
    
    try{
      let res = await publishAndWaitForResponse(publishTopic, payload, responseTopic, qos, retain);
      return cb(null,res);
    }catch(error){
      return cb(error,null);
    }

  },

  /**
   * Copies all elements from lwm2mTemplate (where template_id = deviceTemplateId)
   * to lwm2m, setting device_id = deviceId for each inserted row.
   * 
   * @param {number} deviceId - The target device's ID (res[0].insertId)
   * @param {number} deviceTemplateId - The source template's ID (device.templateId)
   * @returns {Promise}
   */
  associateLwm2mTemplateToDevice : async(deviceId, deviceTemplateId)=>{
    
    // 1. Get all rows from lwm2mTemplate for the given templateId
    let query = `SELECT * FROM ?? where template_id = ?;`
    let table = ["lwm2mTemplate",deviceTemplateId];
    query = mysql.format(query,table);
    let templates = await db.queryRow(query);

    if (!templates || !templates.length) return res; // nothing to copy, return empty array

    const timestamp = moment().utc().format('YYYY-MM-DD HH:mm:ss');
    let res = [];
    
    // 2. Insert each template into lwm2m with device_id
    for (const tpl of templates) {
      // Remove the primary key (if it exists), createdAt and updatedAt
      const { id, createdAt, updatedAt, ...rest } = tpl;
      const data = {
        device_id: deviceId,
        createdAt: timestamp,
        updatedAt: timestamp,
        ...rest
      };
      const insertRes = await db.insert('lwm2m', data);
      res.push(insertRes);
    }

    return res;
  },

  /**
   * Copies all elements from mqttTemplate (where template_id = deviceTemplateId)
   * to mqtt, setting device_id = deviceId for each inserted row.
   * 
   * @param {number} deviceId - The target device's ID (res[0].insertId)
   * @param {number} deviceTemplateId - The source template's ID (device.templateId)
   * @returns {Promise}
   */
  associateMqttTemplateToDevice: async(deviceId, deviceTemplateId)=>{
    
    // 1. Get all rows from mqttTemplate for the given templateId
    let query = `SELECT * FROM ?? where template_id = ?;`
    let table = ["mqttTemplate",deviceTemplateId];
    query = mysql.format(query,table);
    let templates = await db.queryRow(query);

    let res = [];

    if (!templates || !templates?.length) return res; // nothing to copy, return empty array

    const timestamp = moment().utc().format('YYYY-MM-DD HH:mm:ss');
    
    // 2. Insert each template into lwm2m with device_id
    for (const tpl of templates) {
      // Remove the primary key (if it exists), createdAt and updatedAt
      const { id, createdAt, updatedAt, ...rest } = tpl;
      const data = {
        device_id: deviceId,
        createdAt: timestamp,
        updatedAt: timestamp,
        mqttTemplate_id: id,
        ...rest
      };
      const insertRes = await db.insert('mqtt', data);
      res.push(insertRes);
    }

    return res;
  },

  /**
   * Removes all lwm2m rows from a device that were originally associated with a particular template.
   *
   * @param {number} deviceId - The target device's ID.
   * @param {number} deviceTemplateId - The template ID whose elements should be removed from the device.
   * @returns {Promise} - Resolves with the result of the delete operation.
   */
  removeLwm2mTemplateFromDevice: async (deviceId, deviceTemplateId)=>{
    // 1. Get all row keys from lwm2mTemplate for the given templateId
    let query = `SELECT * FROM ?? WHERE template_id = ?;`;
    let table = ["lwm2mTemplate", deviceTemplateId];
    query = mysql.format(query, table);
    let templates = await db.queryRow(query);

    if (!templates || !templates.length) return []; // nothing to delete

    let deleteResults = [];
    for (const tpl of templates) {
      // Build a where clause to match device_id and all template-specific identifying columns except id/timestamps
      const { id, createdAt, updatedAt, template_id, ...keyFields } = tpl;
      // device_id and all key fields must match for deletion
      const where = {
        device_id: deviceId,
        ...keyFields
      };
      // You may want to add template_id: deviceTemplateId to where if it's also stored in lwm2m
      const delRes = await db.delete('lwm2m', where);
      deleteResults.push(delRes);
    }

    return deleteResults;
  },

  /**
   * Removes all mqtt rows from a device that were originally associated with a particular template.
   *
   * @param {number} deviceId - The target device's ID.
   * @param {number} deviceTemplateId - The template ID whose elements should be removed from the device.
   * @returns {Promise} - Resolves with the result of the delete operation.
   */
  removeMqttTemplateFromDevice: async (deviceId, deviceTemplateId)=>{
    // 1. Get all row keys from mqttTemplate for the given templateId
    let query = `SELECT * FROM ?? WHERE template_id = ?;`;
    let table = ["mqttTemplate", deviceTemplateId];
    query = mysql.format(query, table);
    let templates = await db.queryRow(query);

    if (!templates || !templates.length) return []; // nothing to delete

    let deleteResults = [];
    for (const tpl of templates) {
      // Build a where clause to match device_id and all template-specific identifying columns except id/timestamps
      const { id, createdAt, updatedAt, template_id, ...keyFields } = tpl;
      // device_id and all key fields must match for deletion
      const where = {
        device_id: deviceId,
        mqttTemplate_id: id
      };
      // You may want to add template_id: deviceTemplateId to where if it's also stored in mqtt
      const delRes = await db.delete('mqtt', where);
      deleteResults.push(delRes);
    }

    return deleteResults;
  },

  /**
   * Copies all elements from sensorsTemplate (where modelId = deviceModelId)
   * to sensors, setting device_id = deviceId and model_id = modelId for each inserted row.
   * 
   * @param {number} deviceId - The target device's ID (res[0].insertId)
   * @param {number} deviceModelId - The source template's ID (device.modelId)
   * @returns {Promise}
   */
  associateSensorsTemplateToDevice: async (deviceId,deviceModelId)=>{
    // 1. Get all rows from sensorsTemplate for the given modelId
    let query = `SELECT * FROM ?? where model_id = ?;`
    let table = ["sensorsTemplate",deviceModelId];
    query = mysql.format(query,table);
    let sensors = await db.queryRow(query);

    let res = [];

    if (!sensors || !sensors?.length) return res; // nothing to copy, return empty array

    const timestamp = moment().utc().format('YYYY-MM-DD HH:mm:ss');
    
    // 2. Insert each template into lwm2m with device_id
    for (const sensor of sensors) {
      const data = {
        model_id: sensor.model_id || deviceModelId,
        active: sensor.active,
        device_id: deviceId,
        ref: sensor.ref,
        name: sensor.name,
        type: sensor.type,
        property: sensor.property ? sensor.property : '',
        graph: sensor.graph,
        readable: sensor.readable,
        createdAt: timestamp,
        updatedAt: timestamp
      };
      const insertRes = await db.insert('sensors', data);
      res.push(insertRes);
    }

    return res;
  },
};

const MAX_CHUNKED_TIMEOUT = 30000;

function mergeChunks(chunks) {
  const merged = [];
  const indices = Object.keys(chunks).map(Number).sort((a, b) => a - b);
  for (const i of indices) {
    if (Array.isArray(chunks[i])) {
      merged.push(...chunks[i]);
    }
  }
  return merged;
}

async function publishAndWaitForChunkedResponse(publishTopic, messagePayload, responseTopic, qos, retain, timeout = 1000) {
  const safeTimeout = Math.min(timeout, MAX_CHUNKED_TIMEOUT);
  return new Promise((resolve, reject) => {
    const chunks = {};
    let totalChunks = null;
    let timer = null;

    const finish = () => {
      $.mqttClient.unsubscribe(responseTopic);
      $.mqttClient.off('message', messageHandler);
      resolve(mergeChunks(chunks));
    };

    const messageHandler = (topic, message) => {
      if (topic !== responseTopic) return;

      let parsed;
      try {
        parsed = JSON.parse(message.toString());
      } catch (e) {
        return;
      }

      // If no chunking fields present, treat as a single-message response
      if (parsed.c === undefined || parsed.t === undefined) {
        clearTimeout(timer);
        $.mqttClient.unsubscribe(responseTopic);
        $.mqttClient.off('message', messageHandler);
        resolve(parsed);
        return;
      }

      chunks[parsed.c] = parsed.d;
      totalChunks = parsed.t;

      // Check all indices 0..totalChunks-1 have been received using a Set for O(1) lookups
      const receivedIndices = new Set(Object.keys(chunks).map(Number));
      let allReceived = true;
      for (let i = 0; i < totalChunks; i++) {
        if (!receivedIndices.has(i)) { allReceived = false; break; }
      }
      if (allReceived) {
        clearTimeout(timer);
        finish();
      }
    };

    // Publish message
    $.mqttClient.publish(publishTopic, messagePayload, { qos, retain });

    // Subscribe to response topic
    $.mqttClient.subscribe(responseTopic, { qos }, (err) => {
      if (err) {
        return reject(err);
      }

      $.mqttClient.on('message', messageHandler);

      // Resolve with whatever was collected when timeout fires
      timer = setTimeout(() => {
        $.mqttClient.off('message', messageHandler);
        $.mqttClient.unsubscribe(responseTopic);
        resolve(mergeChunks(chunks));
      }, safeTimeout);
    });
  });
}

async function publishAndWaitForResponse(publishTopic, messagePayload, responseTopic, qos, retain, timeout = 5000) {
  return new Promise((resolve, reject) => {
    // Handler for incoming messages
    const messageHandler = (topic, message) => {
      if (topic === responseTopic) {
        // Unsubscribe and clean up
        $.mqttClient.unsubscribe(responseTopic);
        $.mqttClient.off('message', messageHandler);
        resolve(message.toString()); // or parse as needed
      }
    };

    // Publish message
    $.mqttClient.publish(publishTopic, messagePayload, { qos, retain });

    // Subscribe to response topic
    $.mqttClient.subscribe(responseTopic, { qos }, (err) => {
      if (err) {
        return reject(err);
      }

      // Attach message handler
      $.mqttClient.on('message', messageHandler);

      // Optional: set a timeout to reject if no response received
      setTimeout(() => {
        $.mqttClient.off('message', messageHandler);
        $.mqttClient.unsubscribe(responseTopic);
        reject('Response timeout');
      }, timeout);
    });
  });
}
