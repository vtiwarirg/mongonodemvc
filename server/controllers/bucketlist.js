const bucketlist = require('../models/lists');
module.exports = {
    async index(req, res) {
        try {
            const lists = await bucketlist.getAllLists();
            res.json({ success: true, lists: lists });
        } catch (err) {
            res.status(500).json({ success: false, message: `Failed to load all lists. Error: ${err}` });
        }
    },
    async create(req, res, next) {
        let newList = new bucketlist({
            title: req.body.title,
            description: req.body.description,
            category: req.body.category
        });
        try {
            await bucketlist.addList(newList);
            res.status(201).json({ success: true, message: "Added successfully." });
        } catch (err) {
            res.status(400).json({ success: false, message: `Failed to create a new list. Error: ${err}` });
        }
    },
    async delete(req, res, next) {
        //access the parameter which is the id of the item to be deleted
        let id = req.params.id;
        try {
            const deleted = await bucketlist.deleteListById(id);
            if (deleted) {
                res.json({ success: true, message: "Deleted successfully" });
            } else {
                res.status(404).json({ success: false, message: "List not found" });
            }
        } catch (err) {
            res.status(400).json({ success: false, message: `Failed to delete the list. Error: ${err}` });
        }
    }
}