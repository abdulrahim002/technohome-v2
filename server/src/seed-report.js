require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User.model');
const Report = require('./models/Report.model');

async function seedReport() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/technohome');
    console.log('Connected to MongoDB.');

    // Find technician and client
    const tech = await User.findOne({ role: 'technician' });
    const client = await User.findOne({ role: 'client' });

    if (!tech || !client) {
      console.error('Technician or Client not found. Please run seed.js first.');
      process.exit(1);
    }

    // Check if report already exists
    const existing = await Report.findOne({ reporter: client._id, reported: tech._id });
    if (existing) {
      console.log('Report already seeded.');
      process.exit(0);
    }

    // Create a pending report
    await Report.create({
      source: 'chat',
      reporter: client._id,
      reported: tech._id,
      category: 'behavior',
      description: 'لقد تأخر الفني عن الموعد المحدد لأكثر من ساعتين ولم يرد على اتصالاتي الهاتفية، وسلوكه كان غير لبق عند التحدث معه لاحقاً.',
      status: 'pending'
    });

    console.log('Test report seeded successfully!');
  } catch (error) {
    console.error('Error seeding report:', error);
  } finally {
    await mongoose.disconnect();
  }
}

seedReport();
