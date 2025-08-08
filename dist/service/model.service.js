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
exports.ModelService = void 0;
// 📁 src/service/model.service.ts
const common_1 = require("@nestjs/common");
const csv = __importStar(require("csv-parse/sync"));
const dotenv = __importStar(require("dotenv"));
const cos_service_1 = require("./cos.service");
dotenv.config();
let ModelService = class ModelService {
    // Inyecta el servicio de COS
    constructor(cosService) {
        this.cosService = cosService;
    }
    /**
     * Parsea un archivo CSV usando punto y coma como delimitador
     * @param file - Archivo CSV subido
     * @returns { data: any[] } - Preview de los datos
     */
    parseCsv(file) {
        // Usar punto y coma como delimitador para los archivos de entrada
        const records = csv.parse(file.buffer.toString(), { columns: true, delimiter: ';' });
        return { data: records };
    }
    /**
     * Ejecuta un job en la API de Data Platform
     * @param jobIdOverride - ID del job a ejecutar (opcional)
     * @param spaceIdOverride - ID del espacio (opcional)
     * @returns {Promise<{runId: string, status: string}>}
     */
    async runDataPlatformJob(jobIdOverride, spaceIdOverride) {
        var _a, _b, _c, _d, _e;
        const apiKey = process.env.IBM_API_KEY;
        const jobId = jobIdOverride || process.env.IBM_JOB_ID;
        const spaceId = spaceIdOverride || process.env.IBM_SPACE_ID;
        if (!apiKey || !jobId || !spaceId) {
            throw new Error('Faltan variables de entorno: IBM_API_KEY, IBM_JOB_ID o IBM_SPACE_ID');
        }
        // Obtener token de acceso
        const tokenRes = await fetch('https://iam.cloud.ibm.com/identity/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `apikey=${apiKey}&grant_type=urn:ibm:params:oauth:grant-type:apikey`,
        });
        if (!tokenRes.ok) {
            const errorText = await tokenRes.text();
            throw new Error(`Error ${tokenRes.status} al obtener token: ${errorText}`);
        }
        const tokenData = await tokenRes.json();
        const accessToken = tokenData.access_token;
        // Ejecutar el job en Data Platform
        const url = `https://api.dataplatform.cloud.ibm.com/v2/jobs/${jobId}/runs?space_id=${spaceId}`;
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
            },
            body: '{}', // Body vacío
        });
        const responseText = await response.text();
        if (!response.ok) {
            throw new Error(`Error ${response.status} al ejecutar el job: ${responseText}`);
        }
        const result = JSON.parse(responseText);
        // El runId está en result.metadata?.asset_id o en result.entity?.job_run?.runtime_job_id
        const runId = ((_a = result.metadata) === null || _a === void 0 ? void 0 : _a.asset_id) || ((_c = (_b = result.entity) === null || _b === void 0 ? void 0 : _b.job_run) === null || _c === void 0 ? void 0 : _c.runtime_job_id);
        if (!runId) {
            throw new Error('No se pudo obtener el runId del job ejecutado');
        }
        return { runId, status: ((_e = (_d = result.entity) === null || _d === void 0 ? void 0 : _d.job_run) === null || _e === void 0 ? void 0 : _e.state) || 'unknown' };
    }
    /**
     * Espera la finalización del job y obtiene los resultados desde COS
     * @param runId - ID de ejecución del job
     * @param spaceIdOverride - ID del espacio (opcional)
     * @returns {Promise<any>} - Tablas de resultados
     */
    async waitAndGetResults(runId, spaceIdOverride) {
        let attempts = 0;
        const maxAttempts = 120; // 20 minutos máximo (120 * 10 segundos)
        const checkInterval = 10000; // 10 segundos
        while (attempts < maxAttempts) {
            try {
                // Verificar el estado usando Data Platform API
                const status = await this.checkDataPlatformJobStatus(runId, spaceIdOverride);
                if (status === 'Completed') {
                    // Si el job terminó, descarga los resultados
                    return await this.downloadResultsFromBucket();
                }
                if (status === 'Failed') {
                    throw new Error('Job falló');
                }
                if (status === 'Canceled' || status === 'Cancelled') {
                    throw new Error('El job fue cancelado');
                }
                // Estados que indican que el job está en progreso
                const validRunningStates = ['Running', 'Queued', 'Starting', 'In Progress'];
                if (!validRunningStates.includes(status)) {
                    // Estado inesperado, pero continuamos
                }
                await new Promise(resolve => setTimeout(resolve, checkInterval));
                attempts++;
            }
            catch (error) {
                // Si es un error de red o temporal, reintentamos
                if (attempts < 3) {
                    await new Promise(resolve => setTimeout(resolve, 5000));
                    attempts++;
                    continue;
                }
                throw error;
            }
        }
        throw new Error(`Timeout: El job no se completó en ${maxAttempts * checkInterval / 1000 / 60} minutos`);
    }
    /**
     * Verifica el estado de un job en Data Platform
     * @param runId - ID de ejecución del job
     * @param spaceIdOverride - ID del espacio (opcional)
     * @returns {Promise<string>} - Estado del job
     */
    async checkDataPlatformJobStatus(runId, spaceIdOverride) {
        var _a, _b;
        const apiKey = process.env.IBM_API_KEY;
        const spaceId = spaceIdOverride || process.env.IBM_SPACE_ID;
        if (!apiKey || !spaceId) {
            throw new Error('Faltan variables de entorno: IBM_API_KEY o IBM_SPACE_ID');
        }
        // Obtener token de acceso
        const tokenRes = await fetch('https://iam.cloud.ibm.com/identity/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `apikey=${apiKey}&grant_type=urn:ibm:params:oauth:grant-type:apikey`,
        });
        if (!tokenRes.ok) {
            const errorText = await tokenRes.text();
            throw new Error(`Error ${tokenRes.status} al obtener token: ${errorText}`);
        }
        const tokenData = await tokenRes.json();
        const accessToken = tokenData.access_token;
        // Consultar el estado del job
        const url = `https://api.dataplatform.cloud.ibm.com/v2/assets/${runId}?space_id=${spaceId}`;
        const response = await fetch(url, {
            headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
            },
        });
        if (!response.ok) {
            throw new Error(`Error ${response.status} al consultar el estado: ${await response.text()}`);
        }
        const result = await response.json();
        return ((_b = (_a = result.entity) === null || _a === void 0 ? void 0 : _a.job_run) === null || _b === void 0 ? void 0 : _b.state) || 'Unknown';
    }
    /**
     * Descarga los archivos de resultados desde el bucket de COS
     * @returns {Promise<any>} - Tablas de resultados
     */
    async downloadResultsFromBucket() {
        const bucket = process.env.COS_BUCKET;
        if (!bucket) {
            throw new Error('Variable de entorno COS_BUCKET no está definida');
        }
        // Estructura de las tablas de resultados
        const solutionTables = {
            BlendSolution: [],
            OreSolution: [],
            OpenSolution: [],
            WorkSolution: [],
        };
        try {
            // Descargar cada archivo de solución del bucket
            const files = ['BlendSolution.csv', 'OreSolution.csv', 'OpenSolution.csv', 'WorkSolution.csv'];
            for (const fileName of files) {
                try {
                    const buffer = await this.cosService.downloadFile(bucket, fileName);
                    const csvText = buffer.toString('utf-8');
                    const rows = csv.parse(csvText, { columns: true, delimiter: ',' });
                    const tableKey = fileName.replace('.csv', '');
                    solutionTables[tableKey] = rows;
                }
                catch (e) {
                    // Si no se puede descargar un archivo, deja la tabla vacía
                    const tableKey = fileName.replace('.csv', '');
                    solutionTables[tableKey] = [];
                }
            }
            return solutionTables;
        }
        catch (error) {
            throw error;
        }
    }
};
exports.ModelService = ModelService;
exports.ModelService = ModelService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [cos_service_1.CosService])
], ModelService);
