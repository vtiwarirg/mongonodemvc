//Require mongoose package
const mongoose = require('mongoose');

//Define BucketlistSchema with title, description and category
const BucketlistSchema = mongoose.Schema({
    title: {
        type: String,
        required: true
    },
    description: String,
    category: {
        type: String,
        required: true,
        enum: ['High', 'Medium', 'Low']
    }
});

const BucketList = module.exports = mongoose.model('BucketList', BucketlistSchema);

module.exports.getAllLists = async () => {
    return BucketList.find();
}

module.exports.addList = async (newList) => {
    return newList.save();
}

//Here we need to pass an id parameter to BUcketList.remove
module.exports.deleteListById = async (id) => {
    return BucketList.findByIdAndDelete(id);
}