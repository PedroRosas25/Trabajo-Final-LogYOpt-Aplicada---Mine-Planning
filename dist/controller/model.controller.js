"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ModelController = void 0;
// Controlador principal para las rutas relacionadas con el modelo y la integración con IBM Cloud
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const model_service_1 = require("../service/model.service");
const cos_service_1 = require("../service/cos.service");
let ModelController = class ModelController {
    // Inyecta los servicios necesarios
    constructor(modelService, cosService) {
        this.modelService = modelService;
        this.cosService = cosService;
    }
    /**
     * Sube un archivo CSV a IBM Cloud Object Storage y devuelve una preview de los datos
     * Endpoint: POST /model/upload-data
     */
    async uploadData(file) {
        // Sube el archivo a COS
        await this.cosService.uploadFile(file.originalname, file.buffer);
        // Devuelve la preview parseada
        return this.modelService.parseCsv(file);
    }
    /**
     * Ejecuta el modelo en IBM Data Platform según la restricción seleccionada
     * Endpoint: POST /model/execute
     * @param data - Debe incluir la restricción seleccionada
     */
    async executeModel(data) {
        try {
            // Determina el job y spaceId según la restricción
            const restriccion = data.restriccionSeleccionada;
            let jobId = process.env.IBM_JOB_ID;
            let spaceId = process.env.IBM_SPACE_ID;
            if (restriccion === 'Solo obligatorias') {
                jobId = process.env.IBM_JOB_ID_FUNCIONAL;
                spaceId = process.env.IBM_SPACE_ID_FUNCIONAL;
            }
            // Ejecuta el job y retorna el runId y estado
            const result = await this.modelService.runDataPlatformJob(jobId, spaceId);
            return {
                status: 'started',
                runId: result.runId,
                jobStatus: result.status,
                spaceId: spaceId,
            };
        }
        catch (error) {
            throw error;
        }
    }
    /**
     * Espera la finalización del job y obtiene los resultados desde COS
     * Endpoint: GET /model/wait-results/:runId
     * @param runId - ID de ejecución del job
     * @param spaceId - (opcional) espacio de IBM Cloud
     */
    async waitAndGetResults(runId, spaceId) {
        try {
            return await this.modelService.waitAndGetResults(runId, spaceId);
        }
        catch (error) {
            throw error;
        }
    }
    /**
     * Devuelve el estado de las variables de entorno necesarias para la integración
     * Endpoint: GET /model/env-check
     */
    getEnvCheck() {
        return {
            IBM_API_KEY: !!process.env.IBM_API_KEY,
            IBM_JOB_ID: !!process.env.IBM_JOB_ID,
            IBM_SPACE_ID: !!process.env.IBM_SPACE_ID,
            IBM_JOB_ID_FUNCIONAL: !!process.env.IBM_JOB_ID_FUNCIONAL,
            IBM_SPACE_ID_FUNCIONAL: !!process.env.IBM_SPACE_ID_FUNCIONAL,
            COS_BUCKET: !!process.env.COS_BUCKET,
        };
    }
};
exports.ModelController = ModelController;
__decorate([
    (0, common_1.Post)('upload-data'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file')),
    __param(0, (0, common_1.UploadedFile)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], ModelController.prototype, "uploadData", null);
__decorate([
    (0, common_1.Post)('execute'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], ModelController.prototype, "executeModel", null);
__decorate([
    (0, common_1.Get)('wait-results/:runId'),
    __param(0, (0, common_1.Param)('runId')),
    __param(1, (0, common_1.Query)('spaceId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], ModelController.prototype, "waitAndGetResults", null);
__decorate([
    (0, common_1.Get)('env-check'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ModelController.prototype, "getEnvCheck", null);
exports.ModelController = ModelController = __decorate([
    (0, common_1.Controller)('model'),
    __metadata("design:paramtypes", [model_service_1.ModelService,
        cos_service_1.CosService])
], ModelController);
