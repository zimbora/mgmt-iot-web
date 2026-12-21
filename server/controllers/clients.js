var path = require('path');
var Client = require('../models/clients');
var User = require('../models/users');

var Joi = require('joi');
var httpStatus = require('http-status-codes');
var response = require('./response');

function denyPageAccess(req, res, errorMessage){
  const safeErrorMessage = typeof errorMessage === 'string' ? errorMessage : 'Access check failed';

  if(req.originalUrl?.startsWith('/api/'))
    res.json({"Error" : true, "Message" : safeErrorMessage, "Result" : null});
  else
    res.status(httpStatus.FORBIDDEN).render(path.join(__dirname, '../public/views/pages/forbidden'),{
      user:req.user,
      page:'Forbidden',
      message:'You do not have permission to access this page.',
      suggestion:'Please report this to your administrator.',
      redirectPath:'/devices'
    });
}


// a client cannot assign user types with privileges greater than its own
function checkUserLevel(req, res, userId, next){
  User.getLevel(userId,(err,level)=>{
    if(err) return response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);
    if(level == null) return response.error(res,httpStatus.BAD_REQUEST,"user type not found");
    if(level > req.user.level) return response.error(res,httpStatus.FORBIDDEN,"cannot assign privileges greater than your own");
    next();
  });
}

module.exports = {

  add : (req, res, next)=>{

    const val = Joi.object({
      email: Joi.string().email().required(),
      name: Joi.string().required(),
      user: Joi.string().required()
    }).validate(req.body);

    if(val.error){
      response.error(res,httpStatus.BAD_REQUEST,val.error.details[0].message)
    }else{
      const { email, name, user } = req.body;

      checkUserLevel(req,res,user,()=>{
        Client.uniqueNick(email.substring(0,email.indexOf("@")),(err,nick)=>{
          if(err) return response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);

          Client.add(nick,user,"",(err,rows)=>{
            if(!err) response.send(res,rows);
            else response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);
          },{ email, name });
        });
      });
    }
  },

  delete : (req, res, next)=>{

    const val = Joi.object({
      clientID: Joi.string().required()
    }).validate(req.body);

    if(val.error){
      response.error(res,httpStatus.BAD_REQUEST,val.error.details[0].message)
    }else{
      Client.delete(req.body.clientID,(err,rows)=>{
        if(!err) response.send(res,rows);
        else response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);
      });
    }
  },

  update : (req, res, next)=>{

    const val = Joi.object({
      clientID: Joi.string().required(),
      nick: Joi.string().required(),
      name: Joi.string().allow(""),
      email: Joi.string().email().allow(""),
      gmail: Joi.string().email().allow(""),
      user: Joi.string().required()
    }).validate(req.body);

    if(val.error){
      response.error(res,httpStatus.BAD_REQUEST,val.error.details[0].message)
    }else{
      const { clientID, nick, name, email, gmail, user } = req.body;

      checkUserLevel(req,res,user,()=>{
        Client.nickExists(nick,clientID,(err,exists)=>{
          if(err) return response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);
          if(exists) return response.error(res,httpStatus.BAD_REQUEST,"nick already in use");

          Client.update(clientID,{ nick, name, email, gmail, userId: user },(err,rows)=>{
            if(!err) response.send(res,rows);
            else response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);
          });
        });
      });
    }
  },

  list : (req, res, next)=>{
    Client.list((err,rows)=>{
      if(!err) response.send(res,rows);
      else response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);
    });
  },

  listHuman : (req, res, next)=>{
    Client.listHuman((err,rows)=>{
      if(!err) response.send(res,rows);
      else response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);
    });
  },

  // get devices associated to client
  getDevices : (req, res, next)=>{
    Client.getDevices(req.params.client_id,(err,rows)=>{
      if(!err) response.send(res,rows);
      else response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);
    });
  },

  // devices Permission
  addPermission : (req, res, next)=>{

    const val = Joi.object({
      device: Joi.string().required(),
      level: Joi.number().required()
    }).validate(req.body);

    if(val.error){
      response.error(res,httpStatus.BAD_REQUEST,val.error.details[0].message)
    }else{
      Client.addPermission(req.params.client_id,req.body.device,req.body.level,(err,rows)=>{
        if(!err) response.send(res,rows);
        else response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);
      });
    }
  },

  removePermission : (req, res, next)=>{

    const val = Joi.object({
      device: Joi.string().required()
    }).validate(req.body);

    if(val.error){
      response.error(res,httpStatus.BAD_REQUEST,val.error.details[0].message)
    }else{
      Client.removePermission(req.params.client_id,req.body.device,(err,rows)=>{
        if(!err) response.send(res,rows);
        else response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);
      });
    }
  },

  updatePermission : (req, res, next)=>{

    const val = Joi.object({
      device: Joi.string().required(),
      level: Joi.number().required()
    }).validate(req.body);

    if(val.error){
      response.error(res,httpStatus.BAD_REQUEST,val.error.details[0].message)
    }else{
      Client.updatePermission(req.params.client_id,req.body.device,req.body.level,(err,rows)=>{
        if(!err) response.send(res,rows);
        else response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);
      });
    }
  },

  checkDeviceReadAccess : (req, res, next)=>{

    if(req.user.type == "admin")
      return next();

    Client.checkDeviceReadAccess(req.user.client_id,req.user.level,req.params.device_id,(err,access)=>{
      if(err) denyPageAccess(req,res,err);
      else if(!access) denyPageAccess(req,res,"Not allowed");
      else next();
    });
  },

  checkDeviceWriteAccess : (req, res, next)=>{

    if(req.user.type == "admin")
      return next();

    Client.checkDeviceWriteAccess(req.user.client_id,req.user.level,req.params.device_id,(err,access)=>{
      if(err) denyPageAccess(req,res,err);
      else if(!access) denyPageAccess(req,res,"Not allowed");
      else next();
    });
  },

  checkDevicePermissionsAccess : (req, res, next)=>{

    if(req.user.type == "admin")
      return next();

    Client.checkDevicePermissionsAccess(req.user.client_id,req.user.level,req.params.device_id,(err,access)=>{
      if(err) denyPageAccess(req,res,err);
      else if(!access) denyPageAccess(req,res,"Not allowed");
      else next();
    });
  },

  checkAdminAccess : (req,res,next)=>{
    if(req.user.level >= 4)
      next();
    else
      res.json({"Error" : true, "Message" : "Not allowed", "Result" : null})
  },

  getMqttCredentials : (req,res,next)=>{

    Client.getMqttCredentials(req.user.client_id,(err,rows)=>{
      if(!err) response.send(res,rows);
      else response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);
    });
  },

  getClientProfile : (req,res,next)=>{
    Client.getById(req.params.client_id,(err,rows)=>{
      if(!err) response.send(res,rows);
      else response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);
    });
  },

  getProfile : (req,res,next)=>{
    Client.getProfile(req.user.client_id,(err,rows)=>{
      if(!err) response.send(res,rows);
      else response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);
    });
  },

  updateProfile : (req,res,next)=>{

    const val = Joi.object({
      name: Joi.string().required().allow(""),
      gmail: Joi.string().required().allow(""),
    }).validate(req.body);

    if(val.error){
      response.error(res,httpStatus.BAD_REQUEST,val.error.details[0].message)
    }else{
      Client.updateProfile(req.user.client_id,req.body.name,req.body.gmail,(err,rows)=>{
        if(!err) response.send(res,rows);
        else response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);
      });
    }
  },

  regenerateApiToken : (req,res,next)=>{
    Client.regenerateApiToken(req.user.client_id,(err,api_token)=>{
      if(!err) response.send(res,{ api_token });
      else response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);
    });
  },

  findGoogleClient : (req,res,next)=>{

    const val = Joi.object({
      email: Joi.string().required(),
    }).validate(req.query);

    if(val.error){
      response.error(res,httpStatus.BAD_REQUEST,val.error.details[0].message)
    }else{
      Client.findGoogleClient(req.query.email,(err,rows)=>{
        if(!err) response.send(res,rows);
        else response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);
      });
    }
  },

};
