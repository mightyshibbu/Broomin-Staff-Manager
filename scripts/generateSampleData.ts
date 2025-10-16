import { generateSampleAttendanceData } from '../src/utils/sampleDataGenerator';
import localDB from '../src/services/localDb';

// Initialize the database and generate sample data
async function main() {
  try {
    console.log('Initializing database...');
    await localDB.init();
    console.log('Generating sample attendance data...');
    const success = await generateSampleAttendanceData();
    
    if (success) {
      console.log('✅ Successfully generated sample attendance data!');
    } else {
      console.error('❌ Failed to generate sample data');
    }
  } catch (error) {
    console.error('❌ Error generating sample data:', error);
  } finally {
    // Ensure the process exits
    process.exit(0);
  }
}

// Run the script
main();