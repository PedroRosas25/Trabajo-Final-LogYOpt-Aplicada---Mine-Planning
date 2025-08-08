"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CosService = void 0;
// Servicio para interactuar con IBM Cloud Object Storage (COS)
const common_1 = require("@nestjs/common");
const IBM = __importStar(require("ibm-cos-sdk"));
const dotenv = __importStar(require("dotenv"));
dotenv.config();
let CosService = class CosService {
    constructor() {
        // Configura el cliente S3 con las variables de entorno
        this.cos = new IBM.S3({
            endpoint: process.env.COS_ENDPOINT,
            apiKeyId: process.env.COS_API_KEY_ID,
            serviceInstanceId: process.env.COS_INSTANCE_CRN,
            accessKeyId: process.env.COS_ACCESS_KEY_ID,
            secretAccessKey: process.env.COS_SECRET_ACCESS_KEY,
            signatureVersion: 'v4',
        });
    }
    /**
     * Sube un archivo al bucket de COS
     * @param fileName - Nombre del archivo
     * @param buffer - Contenido del archivo
     */
    async uploadFile(fileName, buffer) {
        const bucket = process.env.COS_BUCKET;
        if (!bucket) {
            throw new Error('COS_BUCKET no está definido en las variables de entorno');
        }
        const params = {
            Bucket: bucket,
            Key: fileName,
            Body: buffer,
        };
        return this.cos.upload(params).promise();
    }
    /**
     * Descarga un archivo del bucket de COS
     * @param bucket - Nombre del bucket
     * @param fileName - Nombre del archivo
     * @returns {Promise<Buffer>} - Contenido del archivo
     */
    async downloadFile(bucket, fileName) {
        const params = {
            Bucket: bucket,
            Key: fileName,
        };
        const data = await this.cos.getObject(params).promise();
        if (!data.Body) {
            throw new Error('No se pudo descargar el archivo de COS');
        }
        return Buffer.isBuffer(data.Body) ? data.Body : Buffer.from(data.Body);
    }
};
exports.CosService = CosService;
exports.CosService = CosService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [])
], CosService);
