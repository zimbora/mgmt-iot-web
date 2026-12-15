var Sensor = require('../models/sensors');
var Joi = require('joi');
var httpStatus = require('http-status-codes');
var response = require('./response');
var config = require('../../config/env');

const GRAPH_NUMERIC_TYPES = ['line','area','bar','scatter','step'];

const graphSchema = Joi.object({
  type: Joi.string().valid(...GRAPH_NUMERIC_TYPES,'text').required(),
  yscale: Joi.string().valid('zero','auto')
}).allow(null);

module.exports = {

  add : (req, res, next)=>{

    const val = Joi.object({
      ref: Joi.string().required(),
      name: Joi.string().required(),
      type: Joi.string().required(),
      property: Joi.string().allow('', null),
      readable: Joi.boolean(),
      graph: graphSchema,
    }).validate(req.body);

    const graph = req.body?.graph;
    let graphError = null;
    if(!val.error && graph){
      if(graph.type === 'text' && req.body.type !== 'string')
        graphError = 'graph type text requires sensor type string';
      else if(graph.type !== 'text' && req.body.type === 'string')
        graphError = 'sensor type string only supports graph type text';
      else if(graph.type === 'text' && graph.yscale)
        graphError = 'yscale is only supported for numeric graph types';
    }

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
      Sensor.update(req.body.sensor_id,req.body.property,req.body.value,(err,rows)=>{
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
