import { previewTestData } from './db';
async function main(){const p=await previewTestData(); console.log(JSON.stringify({testOrders:p.testOrders,storeTestOrders:p.storeTestOrders,testCustomers:p.testCustomers,testDrivers:p.testDrivers,protectedDrivers:p.protectedDrivers,testAdmins:p.testAdmins,testUsers:p.testUsers,sampleProtectedDrivers:p.sampleProtectedDrivers},null,2));}
void main();
