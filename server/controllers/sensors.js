var Sensor = require('../models/sensors');
var Joi = require('joi');
var httpStatus = require('http-status-codes');
var response = require('./response');
var config = require('../../config/env');

const { validate: validateGraph, parseGraph } = require('./sensorGraph');

module.exports = {

  add : (req, res, next)=>{

    const val = Joi.object({
      ref: Joi.string().required(),
      name: Joi.string().required(),
      type: Joi.string().required(),
      property: Joi.string().allow('', null),
      readable: Joi.boolean(),
      graph: Joi.any(),
    }).validate(req.body);

    const graph = req.body?.graph;
    const graphError = val.error ? null : validateGraph(graph, req.body.type);

    if(val.error){
      response.error(res,httpStatus.BAD_REQUEST,val.error.details[0].message)
    }else if(graphError){
      response.error(res,httpStatus.BAD_REQUEST,graphError)
    }else{
      Sensor.add(
        null, // no model_id for device-level sensor creation
        req.params.device_id,
        req.body.ref,
        req.body.name,
        req.body.type,
        req.body?.property,
        undefined,
        graph ?? undefined,
        req.body?.readable,
        (err,rows)=>{
          if(!err) response.send(res,rows);
          else response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);
        }
      );
    }
  },

  update : (req, res, next)=>{

    const val = Joi.object({
      sensor_id: Joi.number().required(),
      property: Joi.string().required(),
      value: Joi.string().required()
    }).validate(req.body);

    if(val.error){
      response.error(res,httpStatus.BAD_REQUEST,val.error.details[0].message)
    }else{
      let value = req.body.value;
      if(req.body.property === 'graph'){
        const parsed = parseGraph(value);
        if(parsed.error) return response.error(res,httpStatus.BAD_REQUEST,parsed.error);
        value = parsed.value;
      }
      Sensor.update(req.body.sensor_id,req.body.property,value,(err,rows)=>{
        if(!err) response.send(res,rows);
        else response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);
      });
    }
  },

  delete : (req, res, next)=>{

    const val = Joi.object({
      sensor_id: Joi.number().required(),
    }).validate(req.body);

    if(val.error){
      response.error(res,httpStatus.BAD_REQUEST,val.error.details[0].message)
    }else{
      Sensor.delete(req.body.sensor_id,(err,rows)=>{
        if(!err) response.send(res,rows);
        else response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);
      });
    }
  },

  list : (req, res, next)=>{  
    Sensor.list(req.params?.device_id,(err,rows)=>{
      if(!err) response.send(res,rows);
      else response.error(res,httpStatus.INTERNAL_SERVER_ERROR,err);
    });
  },

}
