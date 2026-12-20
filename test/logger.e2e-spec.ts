import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, Logger } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { FarmerRepository } from '../src/infra/db/farmerRepository';
import { FarmRepository } from '../src/infra/db/farmRepository';
import { PrismaService } from '../src/prisma.service';

jest.mock('../src/prisma.service');
jest.mocked(PrismaService);

describe('Request log (e2e)', () => {
  const uuid = 'b7bd191c-6e93-4029-9d42-15be407cb8e9';

  let app: INestApplication;
  let farmerRepository: FarmerRepository;
  let farmRepository: FarmRepository;
  let logSpy: jest.SpyInstance;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    farmerRepository = moduleFixture.get(FarmerRepository);
    farmRepository = moduleFixture.get(FarmRepository);

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  beforeEach(() => {
    jest.restoreAllMocks();
    jest
      .spyOn(farmerRepository, 'getFarmerByDocument')
      .mockResolvedValue(undefined);
    jest.spyOn(farmerRepository, 'getFarmerById').mockResolvedValue(undefined);
    jest.spyOn(farmerRepository, 'createFarmer').mockResolvedValue(uuid);
    jest.spyOn(farmRepository, 'getFarms').mockResolvedValue([]);
    logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation();
  });

  afterAll(() => app.close());

  // 'finish' may fire just after the client gets the response.
  async function logged(): Promise<string> {
    for (let i = 0; i < 100 && !logSpy.mock.calls.length; i++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(logSpy).toHaveBeenCalledTimes(1);
    return logSpy.mock.calls[0][0];
  }

  it('logs the body field names without their values on create', async () => {
    await request(app.getHttpServer())
      .post('/farmer')
      .send({ name: 'Maria Teste', document: '292.057.320-95' })
      .expect(201);

    const log = await logged();
    expect(log).toMatch(/^POST \/farmer - Status: 201 - Time: \d+ms/);
    expect(log).toContain('Body fields: ["name","document"]');
    expect(log).not.toMatch(/Maria|292/);
  });

  it('logs the body field names without their values on update', async () => {
    await request(app.getHttpServer())
      .patch(`/farmer/${uuid}`)
      .send({ name: 'Maria Teste' })
      .expect(404);

    const log = await logged();
    expect(log).toContain('Body fields: ["name"]');
    expect(log).not.toContain('Maria');
  });

  it.each([
    ['JSON sent as a form', '{"name":"Maria Teste"}'],
    ['a name with an unescaped &', 'name=Joao&Maria'],
    ['a document as a field name', '29205732095=x'],
  ])('masks unknown body fields: %s', async (_, payload) => {
    await request(app.getHttpServer())
      .patch(`/farmer/${uuid}`)
      .type('form')
      .send(payload)
      .expect(404);

    const log = await logged();
    expect(log).toMatch(/Body fields: \[.*"\*\*\*"\]/);
    expect(log).not.toMatch(/Maria|292/);
  });

  it.each([
    ['CPF with digits only', '29205732095', '***'],
    ['formatted CPF', '292.057.320-95', '***'],
    ['encoded CNPJ', '33.487.511%2F0001-39', '***'],
    ['CNPJ spanning two segments', '33.487.511/0001-39', '***/***'],
    ['name', 'Maria', '***'],
  ])('masks a %s in the path', async (_, value, expected) => {
    await request(app.getHttpServer()).get(`/farmer/${value}`).expect(404);

    const log = await logged();
    expect(log.startsWith(`GET /farmer/${expected} - Status: 404`)).toBe(true);
    expect(log).not.toMatch(/Maria|292|33\.487|0001/);
  });

  it('keeps known routes and UUIDs in the path', async () => {
    await request(app.getHttpServer()).get(`/farmer/${uuid}`).expect(404);

    expect(await logged()).toMatch(new RegExp(`^GET /farmer/${uuid} - `));
  });

  it('keeps UUIDs in the query', async () => {
    await request(app.getHttpServer()).get(`/farm?farmer=${uuid}`).expect(200);

    const log = await logged();
    expect(log).toMatch(/^GET \/farm - /);
    expect(log).toContain(`Query: {"farmer":"${uuid}"}`);
  });

  it.each([
    ['document', 'farmer=292.057.320-95', '{"farmer":"***"}'],
    ['name', 'farmer=Maria', '{"farmer":"***"}'],
    ['repeated value', 'farmer=Maria&farmer=292', '{"farmer":"***"}'],
    ['unknown parameter', 'Maria=292', '{"***":"***"}'],
  ])('masks a %s in the query', async (_, query, expected) => {
    await request(app.getHttpServer()).get(`/farm?${query}`).expect(200);

    const log = await logged();
    expect(log).toContain(`Query: ${expected}`);
    expect(log).not.toMatch(/Maria|292/);
  });
});
